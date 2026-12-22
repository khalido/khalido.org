#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""
Build static/data/epoch-ai-compute.db and colocated summary.json from Epoch AI's
CC BY 4.0 public CSV datasets (data centers, timelines, GPU clusters, ML hardware,
and notable AI models).

Usage:
  uv run content/posts/global-ai-compute-datasette/_scripts/build_db.py
  uv run content/posts/global-ai-compute-datasette/_scripts/build_db.py --csv-dir /path/to/cached/csvs
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sqlite3
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]
POST_DIR = Path(__file__).resolve().parents[1]
OUT_DB = REPO_ROOT / "static" / "data" / "epoch-ai-compute.db"
OUT_SUMMARY = POST_DIR / "summary.json"

EPOCH_URLS = {
    "data_centers.csv": "https://epoch.ai/data/data_centers/data_centers.csv",
    "data_center_timelines.csv": "https://epoch.ai/data/data_centers/data_center_timelines.csv",
    "gpu_clusters.csv": "https://epoch.ai/data/gpu_clusters.csv",
    "ml_hardware.csv": "https://epoch.ai/data/ml_hardware.csv",
    "notable_ai_models.csv": "https://epoch.ai/data/notable_ai_models.csv",
}


def to_float(val: str | None) -> float | None:
    if val is None:
        return None
    s = val.strip().replace(",", "")
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def to_int(val: str | None) -> int | None:
    f = to_float(val)
    return int(round(f)) if f is not None else None


def clean_tag_noise(val: str | None) -> str:
    if not val:
        return ""
    # Epoch's Airtable export appends confidence tags like " #confident", " #likely", " #speculative"
    cleaned = re.sub(r"\s+#[a-zA-Z0-9_-]+", "", val)
    parts = [p.strip() for p in cleaned.split(",") if p.strip()]
    return ", ".join(parts)


def norm_country(val: str | None) -> str:
    if not val:
        return ""
    s = val.strip()
    if s in ("United States of America", "USA", "US"):
        return "United States"
    if s in ("UK", "United Kingdom of Great Britain and Northern Ireland"):
        return "United Kingdom"
    return s


def load_csv(csv_dir: Path | None, filename: str) -> list[dict[str, str]]:
    if csv_dir and (csv_dir / filename).exists():
        path = csv_dir / filename
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            return list(csv.DictReader(f))
    url = EPOCH_URLS[filename]
    print(f"Downloading {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "khalido.org/epoch-builder"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        text = resp.read().decode("utf-8-sig")
    return list(csv.DictReader(text.splitlines()))


def build(csv_dir: Path | None) -> None:
    OUT_DB.parent.mkdir(parents=True, exist_ok=True)
    if OUT_DB.exists():
        OUT_DB.unlink()

    dc_rows = load_csv(csv_dir, "data_centers.csv")
    tl_rows = load_csv(csv_dir, "data_center_timelines.csv")
    gc_rows = load_csv(csv_dir, "gpu_clusters.csv")
    hw_rows = load_csv(csv_dir, "ml_hardware.csv")
    md_rows = load_csv(csv_dir, "notable_ai_models.csv")

    conn = sqlite3.connect(OUT_DB)
    cur = conn.cursor()

    cur.executescript(
        """
        PRAGMA journal_mode = OFF;
        PRAGMA synchronous = OFF;

        CREATE TABLE data_centers (
            name TEXT PRIMARY KEY,
            owner TEXT,
            users TEXT,
            country TEXT,
            address TEXT,
            project TEXT,
            current_power_mw REAL,
            current_h100_equivalents REAL,
            capital_cost_usd_b REAL,
            current_chip_types TEXT,
            all_chip_types TEXT,
            energy_companies TEXT,
            investors TEXT
        );

        CREATE TABLE data_center_timelines (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            data_center TEXT,
            date TEXT,
            construction_status TEXT,
            buildings_operational REAL,
            it_power_mw REAL,
            power_mw REAL,
            h100_equivalents REAL,
            capital_cost_usd_b REAL,
            compute_cost_usd_b REAL,
            construction_cost_usd_b REAL,
            annual_opex_usd_b REAL,
            water_use_mgd REAL
        );

        CREATE TABLE gpu_clusters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            status TEXT,
            certainty TEXT,
            country TEXT,
            owner TEXT,
            users TEXT,
            sector TEXT,
            first_operational_date TEXT,
            h100_equivalents REAL,
            power_mw REAL,
            chip_type_primary TEXT,
            chip_qty_primary INTEGER,
            chip_type_secondary TEXT,
            chip_qty_secondary INTEGER,
            total_chips INTEGER,
            gpu_supplier TEXT,
            hardware_cost_usd REAL,
            location TEXT,
            latitude REAL,
            longitude REAL,
            noteworthy INTEGER
        );

        CREATE TABLE ml_hardware (
            hardware_name TEXT PRIMARY KEY,
            manufacturer TEXT,
            type TEXT,
            release_date TEXT,
            release_price_usd REAL,
            fp16_flops REAL,
            fp8_flops REAL,
            fp4_flops REAL,
            memory_gb REAL,
            memory_bw_tb_s REAL,
            tdp_w REAL,
            process_nm REAL,
            foundry TEXT,
            inference_index_gb300e REAL
        );

        CREATE TABLE notable_ai_models (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            model TEXT,
            organization TEXT,
            country TEXT,
            publication_date TEXT,
            domain TEXT,
            parameters REAL,
            active_parameters REAL,
            training_compute_flop REAL,
            training_dataset_tokens REAL,
            training_hardware TEXT,
            hardware_quantity REAL,
            training_cost_2023_usd REAL,
            open_weights TEXT,
            frontier_model TEXT,
            accessibility TEXT,
            link TEXT
        );
        """
    )

    for r in dc_rows:
        name = (r.get("Name") or "").strip()
        if not name:
            continue
        cur.execute(
            """INSERT OR REPLACE INTO data_centers VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                name,
                clean_tag_noise(r.get("Owner")),
                clean_tag_noise(r.get("Users")),
                norm_country(r.get("Country")),
                (r.get("Address") or "").strip(),
                (r.get("Project") or "").strip(),
                to_float(r.get("Current power (MW)")),
                to_float(r.get("Current H100 equivalents")),
                to_float(r.get("Current total capital cost (2025 USD billions)")),
                (r.get("Current chip types") or "").strip(),
                (r.get("All chip types") or "").strip(),
                clean_tag_noise(r.get("Energy companies")),
                clean_tag_noise(r.get("Investors")),
            ),
        )

    for r in tl_rows:
        dc = (r.get("Data center") or "").strip()
        dt = (r.get("Date") or "").strip()
        if not dc or not dt:
            continue
        cur.execute(
            """INSERT INTO data_center_timelines
               (data_center, date, construction_status, buildings_operational, it_power_mw, power_mw,
                h100_equivalents, capital_cost_usd_b, compute_cost_usd_b, construction_cost_usd_b,
                annual_opex_usd_b, water_use_mgd)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                dc,
                dt,
                (r.get("Construction status") or "").strip(),
                to_float(r.get("Buildings operational")),
                to_float(r.get("IT power (MW)")),
                to_float(r.get("Power (MW)")),
                to_float(r.get("H100 equivalents")),
                to_float(r.get("Total capital cost (2025 USD billions)")),
                to_float(r.get("Compute cost (2025 USD billions)")),
                to_float(r.get("Construction cost (2025 USD billions)")),
                to_float(r.get("Annual operating cost (2025 USD billions)")),
                to_float(r.get("Water use (MGD)")),
            ),
        )

    for r in gc_rows:
        name = (r.get("Name") or "").strip()
        if not name:
            continue
        cur.execute(
            """INSERT INTO gpu_clusters
               (name, status, certainty, country, owner, users, sector, first_operational_date,
                h100_equivalents, power_mw, chip_type_primary, chip_qty_primary,
                chip_type_secondary, chip_qty_secondary, total_chips, gpu_supplier,
                hardware_cost_usd, location, latitude, longitude, noteworthy)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                name,
                (r.get("Status") or "").strip(),
                (r.get("Certainty") or "").strip(),
                norm_country(r.get("Country")),
                clean_tag_noise(r.get("Owner")),
                clean_tag_noise(r.get("Users")),
                (r.get("Sector") or "").strip(),
                (r.get("First Operational Date") or "").strip(),
                to_float(r.get("H100 equivalents")),
                to_float(r.get("Power Capacity (MW)")),
                (r.get("Chip type (primary)") or "").strip(),
                to_int(r.get("Chip quantity (primary)")),
                (r.get("Chip type (secondary)") or "").strip(),
                to_int(r.get("Chip quantity (secondary)")),
                to_int(r.get("Total number of AI chips")),
                (r.get("GPU Supplier (primary)") or "").strip(),
                to_float(r.get("Hardware Cost")),
                (r.get("Location") or "").strip(),
                to_float(r.get("latitude")),
                to_float(r.get("longitude")),
                1 if (r.get("Noteworthy") or "").strip().lower() == "true" else 0,
            ),
        )

    for r in hw_rows:
        name = (r.get("Hardware name") or "").strip()
        if not name:
            continue
        mem_bytes = to_float(r.get("Memory (bytes)"))
        bw_bytes = to_float(r.get("Memory bandwidth (byte/s)"))
        cur.execute(
            """INSERT OR REPLACE INTO ml_hardware VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                name,
                (r.get("Manufacturer") or "").strip(),
                (r.get("Type") or "").strip(),
                (r.get("Release date") or "").strip(),
                to_float(r.get("Release price (USD)")),
                to_float(r.get("Tensor-FP16/BF16 performance (FLOP/s)")),
                to_float(r.get("FP8 performance (FLOP/s)")),
                to_float(r.get("FP4 performance (FLOP/s)")),
                round(mem_bytes / 1e9, 2) if mem_bytes else None,
                round(bw_bytes / 1e12, 3) if bw_bytes else None,
                to_float(r.get("TDP (W)")),
                to_float(r.get("Process size (nm)")),
                (r.get("Foundry") or "").strip(),
                to_float(r.get("Inference Performance Index (GB300e)")),
            ),
        )

    for r in md_rows:
        model = (r.get("Model") or "").strip()
        if not model:
            continue
        first_link = ((r.get("Link") or "").strip().splitlines() or [""])[0].strip()
        cur.execute(
            """INSERT INTO notable_ai_models
               (model, organization, country, publication_date, domain, parameters,
                active_parameters, training_compute_flop, training_dataset_tokens,
                training_hardware, hardware_quantity, training_cost_2023_usd,
                open_weights, frontier_model, accessibility, link)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                model,
                (r.get("Organization") or "").strip(),
                norm_country(r.get("Country (of organization)")),
                (r.get("Publication date") or "").strip(),
                (r.get("Domain") or "").strip(),
                to_float(r.get("Parameters")),
                to_float(r.get("Active parameters")),
                to_float(r.get("Training compute (FLOP)")),
                to_float(r.get("Training dataset size (total)")),
                (r.get("Training hardware") or "").strip(),
                to_float(r.get("Hardware quantity")),
                to_float(r.get("Training compute cost (2023 USD)")),
                (r.get("Open model weights?") or "").strip(),
                (r.get("Frontier model") or "").strip(),
                (r.get("Model accessibility") or "").strip(),
                first_link,
            ),
        )

    cur.executescript(
        """
        CREATE INDEX idx_dc_country ON data_centers(country);
        CREATE INDEX idx_dc_power ON data_centers(current_power_mw DESC);
        CREATE INDEX idx_tl_dc_date ON data_center_timelines(data_center, date);
        CREATE INDEX idx_gc_status_country ON gpu_clusters(status, country);
        CREATE INDEX idx_gc_chip ON gpu_clusters(chip_type_primary);
        CREATE INDEX idx_hw_mfg ON ml_hardware(manufacturer, release_date);
        CREATE INDEX idx_models_date ON notable_ai_models(publication_date DESC);
        CREATE INDEX idx_models_org ON notable_ai_models(organization);

        CREATE VIEW v_power_by_country AS
        SELECT
            country,
            count(*) AS campuses,
            round(sum(coalesce(current_power_mw, 0)), 1) AS total_power_mw,
            round(sum(coalesce(current_h100_equivalents, 0)) / 1e6, 2) AS total_h100e_millions,
            round(sum(coalesce(capital_cost_usd_b, 0)), 1) AS total_capex_usd_b
        FROM data_centers
        WHERE country != ''
        GROUP BY country
        ORDER BY total_power_mw DESC;

        CREATE VIEW v_clusters_by_chip AS
        SELECT
            g.chip_type_primary AS chip,
            coalesce(h.manufacturer, g.gpu_supplier) AS manufacturer,
            h.release_date,
            h.tdp_w,
            count(*) AS clusters,
            sum(coalesce(g.chip_qty_primary, 0)) AS total_chips,
            round(sum(coalesce(g.h100_equivalents, 0)) / 1e3, 1) AS h100e_thousands,
            round(sum(coalesce(g.power_mw, 0)), 1) AS total_mw
        FROM gpu_clusters g
        LEFT JOIN ml_hardware h ON h.hardware_name = g.chip_type_primary
        WHERE g.status = 'Existing' AND g.chip_type_primary != ''
        GROUP BY g.chip_type_primary
        ORDER BY h100e_thousands DESC;

        VACUUM;
        ANALYZE;
        """
    )
    conn.commit()

    # Build lightweight colocated summary.json for instant SSR charts before Pyodide loads
    counts = {
        "data_centers": cur.execute("SELECT count(*) FROM data_centers").fetchone()[0],
        "timelines": cur.execute("SELECT count(*) FROM data_center_timelines").fetchone()[0],
        "gpu_clusters": cur.execute("SELECT count(*) FROM gpu_clusters").fetchone()[0],
        "ml_hardware": cur.execute("SELECT count(*) FROM ml_hardware").fetchone()[0],
        "notable_ai_models": cur.execute("SELECT count(*) FROM notable_ai_models").fetchone()[0],
    }

    top_campuses = [
        {
            "name": row[0],
            "owner": row[1],
            "country": row[2],
            "power_mw": round(row[3] or 0, 1),
            "h100e_k": round((row[4] or 0) / 1000.0, 1),
            "capex_b": round(row[5] or 0, 1),
            "chips": row[6],
        }
        for row in cur.execute(
            """SELECT name, owner, country, current_power_mw, current_h100_equivalents,
                      capital_cost_usd_b, current_chip_types
               FROM data_centers
               WHERE current_power_mw IS NOT NULL
               ORDER BY current_power_mw DESC
               LIMIT 14"""
        )
    ]

    by_country = [
        {
            "country": row[0],
            "campuses": row[1],
            "power_mw": row[2],
            "h100e_m": row[3],
            "capex_b": row[4],
        }
        for row in cur.execute("SELECT * FROM v_power_by_country LIMIT 12")
    ]

    # Cumulative operational power (MW) across tracked data centers by quarter
    # For each quarter-end date from 2024-Q1 to 2026-Q4, sum each data center's latest known power <= date
    quarters = [
        ("2024-Q1", "2024-03-31", False),
        ("2024-Q2", "2024-06-30", False),
        ("2024-Q3", "2024-09-30", False),
        ("2024-Q4", "2024-12-31", False),
        ("2025-Q1", "2025-03-31", False),
        ("2025-Q2", "2025-06-30", False),
        ("2025-Q3", "2025-09-30", False),
        ("2025-Q4", "2025-12-31", False),
        ("2026-Q1", "2026-03-31", False),
        ("2026-Q2", "2026-06-30", False),
        ("2026-Q3", "2026-09-30", False),
        ("2026-Q4", "2026-12-31", False),
        ("2027-Q2", "2027-06-30", True),
        ("2027-Q4", "2027-12-31", True),
        ("2028-Q2", "2028-06-30", True),
        ("2028-Q4", "2028-12-31", True),
    ]
    power_timeline = []
    for label, cutoff, projected in quarters:
        row = cur.execute(
            """
            WITH latest AS (
                SELECT data_center, power_mw, h100_equivalents,
                       row_number() OVER (PARTITION BY data_center ORDER BY date DESC, id DESC) AS rn
                FROM data_center_timelines
                WHERE date <= ? AND power_mw IS NOT NULL
            )
            SELECT round(sum(power_mw), 0), round(sum(coalesce(h100_equivalents, 0)) / 1e6, 2),
                   count(CASE WHEN power_mw > 0 THEN 1 END)
            FROM latest WHERE rn = 1
            """,
            (cutoff,),
        ).fetchone()
        power_timeline.append(
            {
                "quarter": label,
                "cutoff": cutoff,
                "projected": projected,
                "power_mw": row[0] or 0,
                "h100e_m": row[1] or 0,
                "active_campuses": row[2] or 0,
            }
        )

    top_chips = [
        {
            "chip": row[0],
            "manufacturer": row[1],
            "clusters": row[4],
            "chips": row[5],
            "h100e_k": row[6],
            "mw": row[7],
        }
        for row in cur.execute("SELECT * FROM v_clusters_by_chip LIMIT 10")
    ]

    latest_model_date = cur.execute(
        "SELECT max(publication_date) FROM notable_ai_models WHERE publication_date != ''"
    ).fetchone()[0]
    total_dc_mw = cur.execute("SELECT round(sum(coalesce(current_power_mw, 0)), 0) FROM data_centers").fetchone()[0]
    total_dc_h100e_m = cur.execute(
        "SELECT round(sum(coalesce(current_h100_equivalents, 0)) / 1e6, 2) FROM data_centers"
    ).fetchone()[0]

    db_size_kb = round(OUT_DB.stat().st_size / 1024, 1)
    summary = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "source": "Epoch AI (CC BY 4.0)",
        "dbPath": "/data/epoch-ai-compute.db",
        "dbSizeKb": db_size_kb,
        "latestModelDate": latest_model_date,
        "totals": {
            "trackedCampusPowerMw": total_dc_mw,
            "trackedCampusH100eMillions": total_dc_h100e_m,
        },
        "counts": counts,
        "topCampuses": top_campuses,
        "byCountry": by_country,
        "powerTimeline": power_timeline,
        "topChips": top_chips,
    }

    OUT_SUMMARY.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    conn.close()

    print(f"Built {OUT_DB} ({db_size_kb} KB)")
    print(f"Wrote {OUT_SUMMARY}")
    print("Counts:", counts)
    print(f"Total tracked campus power: {total_dc_mw} MW ({total_dc_h100e_m}M H100e)")
    print("Top 5 campuses:", [(c["name"], c["owner"], c["power_mw"]) for c in top_campuses[:5]])
    print("By country:", [(c["country"], c["campuses"], c["power_mw"]) for c in by_country[:6]])
    print("Timeline:", [(q["quarter"], q["power_mw"], q["h100e_m"]) for q in power_timeline])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv-dir", type=Path, default=None)
    args = parser.parse_args()
    build(args.csv_dir)
