---
title: "Who Can Actually Buy a House in Australia? Multiples of Income"
date: 2026-12-09
summary: "Looking backwards at Australia's housing multiple — who buys at the median vs the 90th percentile, where the 2026 pullback sits historically, and how it compares to other rich countries."
tags:
  - australia
  - housing
  - data
  - dataviz
draft: true
---

TODO: write this — intro framing: looking backwards at the Australian housing market as prices pull back in 2026, and why dollar prices hide what actually matters (multiples of income across different percentiles).

## Who is buying what?

TODO: write this — is the median household buying the median house? What about a 90th-percentile household? Who is actually buying at the top?

<IncomeHouseExplorer />

:::ai
**Data notes & sources (verified December 2026):**
- **Household income percentiles:** [Grattan Institute 2026 Budget Cheat Sheet](https://grattan.edu.au/news/what-do-australians-earn-and-own-grattan-institutes-2026-budget-cheat-sheet-has-the-answers/) (May 2026, HILDA microdata inflated to 2026 AUD). Reported gross household income: **10th** $32k, **20th** $53k, **50th (median)** $127k, **80th** $233k, **90th** $310k, **95th** $387k. Intermediate percentiles (25th, 75th) are interpolated; the optional Sydney toggle scales by the ABS 2021 Census Greater Sydney / Australia median ratio (1.19×). Note: the ABS withheld its 2023–24 *Survey of Income and Housing* in July 2025 due to data quality issues.
- **Dwelling prices:** [Cotality (formerly CoreLogic) HVI (Nov 2026)](https://www.cotality.com/) — Australia median dwelling **$867,834** (-8.5% from Apr 2026 peak), Sydney all dwellings **$1,153,298** (-11.9% from Feb 2026 peak), Sydney houses **$1,403,117** (-13.6% from ~$1.62M Feb 2026 peak), Melbourne dwellings **$767,581**. Exact upper-quartile/decile dollar cutoffs are paywalled, so the top two presets are marked as illustrative tiers.
- **Who is actually transacting:** [PropTrack](https://www.rea-group.com/) estimates a median-income household can afford roughly **10–11%** of homes sold in NSW. [PEXA](https://www.pexa.com.au/) found **26.5%–28.5%** (~1 in 4, $138B/yr) of residential purchases are all-cash with no mortgage. The [RBA Bulletin (May 2026)](https://www.rba.gov.au/) shows ~40% of Australia's 3.3M property investors sit in the top 20% of earners, while the [Productivity Commission](https://www.pc.gov.au/) estimates ~$120B/yr in intergenerational wealth transfers.
:::

## Looking backwards: peak, pullback, and rich-country peers

TODO: write this — where did the peak sit, where does late 2026 correspond to in the past, and how does Australia stack up against the US, UK, Canada, and NZ?

<BubbleHistoryChart />

:::ai
**Methodology & international comparisons (verified December 2026):**
- **Historical curve:** Quarterly [OECD Analytical House Prices (`HPI_YDH`, 2015=100)](https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/) from 1980-Q1 through 2026-Q3, scaled to the [Demographia 2026 Edition](https://www.fcpp.org/wp-content/uploads/Demographia2026.pdf) Q3-2025 Median Multiple (**9.9×** Australia major markets; **14.0×** Sydney).
- **Where the 2026 pullback lands:** Australia's implied multiple peaked in **2026-Q1 (10.2×)** and eased to **9.6× in 2026-Q3** — only unwinding back to **2025-Q1** levels, still roughly **2× the US (4.5×)** and nearly **2× the UK (5.2×)** or **Canada (5.4×)**.
- **Historical bubble context:** At **14.0×**, Sydney (#2 globally behind Hong Kong at 14.1×) sits inside the ~13–18× range of **1990 bubble Tokyo**; Australia's national major-market multiple (**9.9×**) is roughly double the **2006 US subprime peak (~4.6–5.0×)**.
:::

## Data pipeline notes

TODO: write this — brief note on how the offline dataset is built (`_scripts/build_data.ts` pulls live OECD SDMX CSV and writes the ~145 KB `data.json` checked into this post folder).

## References & data sources

:::ai
Every series and benchmark used in the charts above (verified December 2026):

| Dataset / Source | What it provides | Vintage / Scope | Raw vs derived |
| :--- | :--- | :--- | :--- |
| [OECD Analytical House Prices (`HPI_YDH`)](https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/) | Quarterly price-to-income index (`2015 = 100`) for Australia, US, UK, Canada, NZ, Japan, Germany | 1980-Q1 to 2026-Q3 | Raw SDMX CSV pulled offline by `_scripts/build_data.ts`; also scaled to Demographia Q3 2025 for the `×` view |
| [Demographia International Housing Affordability (2026 Ed.)](https://www.fcpp.org/wp-content/uploads/Demographia2026.pdf) | Median Multiple (median house price ÷ median gross household income) across 95 major markets | Q3 2025 | Directly reported (Australia 9.9×, Sydney 14.0×, US 4.5×, UK 5.2×, Canada 5.4×, NZ 7.7×) |
| [Grattan Institute 2026 Budget Cheat Sheet](https://grattan.edu.au/news/what-do-australians-earn-and-own-grattan-institutes-2026-budget-cheat-sheet-has-the-answers/) | Australian gross & disposable household income percentiles (P10, P20, P50, P80, P90, P95; based on HILDA) | May 2026 (2026 AUD) | Directly reported for 6 percentiles; P25 & P75 interpolated; Sydney toggle scales by 1.19× (ABS 2021 Census) |
| [Cotality Home Value Index](https://www.cotality.com/) | Monthly median dwelling & house values for Australia, Sydney, Melbourne (peak vs pullback) | Nov 2026 (peaks Feb–Apr 2026) | Directly reported medians; upper-quartile (~75th) & prestige (~90th) presets flagged as illustrative |
| [ABS Total Value of Dwellings](https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/total-value-dwellings/latest-release) | Official national & state mean dwelling values (11.57M dwellings) | Sep Qtr 2026 (rel. 1 Dec 2026) | Directly reported cross-check |
| [PEXA Cash Purchases](https://www.pexa.com.au/), [RBA Bulletin (May 2026)](https://www.rba.gov.au/), [PropTrack](https://www.rea-group.com/), [Productivity Commission](https://www.pc.gov.au/) | Buyer composition: cash buyers (~27%), investor income distribution, affordability share (~10–11% NSW), intergenerational transfers (~$120B/yr) | 2024–2026 | Directly reported context |
:::
