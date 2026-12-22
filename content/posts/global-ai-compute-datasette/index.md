---
title: "Where the World's AI Compute Lives (with Datasette Lite)"
date: 2026-12-22
summary: "Exploring Epoch AI's global AI data center, GPU cluster, hardware, and model tables directly in the browser with Simon Willison's <datasette-lite> Web Component."
tags:
  - ai
  - data
  - sql
  - python
draft: true
---

TODO: write this — why I've followed Datasette for years, how Simon Willison's work inspired my Python & data analysis setup, and trying out his new `<datasette-lite>` Web Component on a real dataset I actually want to query.

<ComputeExplorer />

## What's inside the SQLite database

:::ai
This 744 KB static SQLite database ([`/data/epoch-ai-compute.db`](/data/epoch-ai-compute.db)) was built on December 22, 2026 from five [Epoch AI](https://epoch.ai/data) public CSVs (CC BY 4.0) using [`_scripts/build_db.py`](https://github.com/khalido/khalido.org) (`uv run`):

| Table / View | Rows | What it covers |
| :--- | ---: | :--- |
| `data_centers` | 101 | Hyperscale AI campuses — operational power (MW), H100 equivalents, capex (2025 USD B), owner, users, chips, energy partners |
| `data_center_timelines` | 625 | Historical & permitted construction milestones (2018 through March 2030), including IT power, water use (MGD), and capital cost |
| `gpu_clusters` | 482 | Public & anonymized AI supercomputers with primary/secondary chip types, quantities, power, and coordinates |
| `ml_hardware` | 183 | GPUs, TPUs, and AI accelerators (up through NVIDIA VR200 Vera Rubin, released Sept 2026) with FP16/FP8/FP4 FLOP/s, memory, and TDP |
| `notable_ai_models` | 1,119 | Notable AI models through Dec 17, 2026 (training FLOP, parameters, active parameters, hardware, open-weights status) |
| `v_power_by_country` | 14 | Pre-joined rollup of tracked campus count, MW, H100e, and capex by country |
| `v_clusters_by_chip` | — | Existing `gpu_clusters` joined to `ml_hardware` by chip type |

Headline numbers from the Dec 22, 2026 snapshot: **16.4 GW** (17.5M H100-equivalents) operational across 101 tracked campuses — **82%** in the United States (13.6 GW across 79 campuses), followed by Malaysia (1.25 GW) and China (1.05 GW). The permitted timeline pipeline reaches **50.3 GW** (64.4M H100e) by the end of 2028. *(Claims verified December 2026.)*
:::

## Notes on `<datasette-lite>`

TODO: write this — impressions of embedding `<datasette-lite>` as a Web Component in a static blog post (Pyodide boot speed, same-origin service worker, SQL-first exploration vs static charts).

## References

- [Simon Willison — Day 20: `<datasette-lite>` Web Component](https://datasette.io/videos/day-20-datasette-lite-web-component) ([announcement](https://x.com/simonw/status/2134789843771420990))
- [simonw/datasette-lite on GitHub](https://github.com/simonw/datasette-lite)
- [Epoch AI — Frontier Data Centers](https://epoch.ai/data/data-centers) & [AI Supercomputers](https://epoch.ai/data/gpu-clusters) (CC BY 4.0)
