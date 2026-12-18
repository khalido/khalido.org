---
title: "The Australian Housing Monster"
date: 2026-12-10
summary: "Looking backwards at the madness of Australian house-price multiples as 2026 prices pull back — and how rent, rates, and mortgages quietly swallowed the banks, small business, and economic complexity."
tags:
  - australia
  - housing
  - economics
  - data
  - dataviz
draft: true
---

TODO: write this — intro framing:
- Curiosity about what actually happened to Sydney & Australian house prices, now that prices are finally pulling back in 2026.
- Two-part thesis: (1) the multiples Australians were buying at were utter madness compared to other rich countries, and (2) **rent is the monster that ate everything** — distorting bank credit, making 1–20 person local businesses brutally hard to start, and locking capital out of a more complex economy.
- Nuance note: Australia still has a vibrant economy and real bright spots — easing into the argument rather than yelling "collapse".
- Optional pithy line on Canada's long-running housing bear blog *Greater Fool*[^greaterfool].

## 1. The madness in multiples: who is actually buying what?

TODO: write this — why dollar prices obscure the real story, and what happens when you convert everything to multiples of household income:
- Is the median household buying the median house? (No — marginal buyers with equity, cash, or family wealth set the clearing price.)
- What does a 90th-percentile household pay for a Sydney house vs an upper-quartile/prestige home?
- Bridge the headline numbers cleanly: Demographia's **14.0×** measures median detached *houses*, whereas on Cotality's Nov 2026 medians against Sydney household income (~$151k), all Sydney *dwellings* (including units) sit around **7.6×** and detached houses around **9.3×** (down from ~10.8× at the Feb 2026 peak).

<IncomeHouseExplorer />

:::ai
**Data notes & buyer composition (verified December 2026):**
- **Household income percentiles:** [Grattan Institute 2026 Budget Cheat Sheet](https://grattan.edu.au/news/what-do-australians-earn-and-own-grattan-institutes-2026-budget-cheat-sheet-has-the-answers/) (May 2026, HILDA microdata inflated to 2026 AUD). Gross household income: **10th** $32k, **20th** $53k, **50th (median)** $127k, **80th** $233k, **90th** $310k, **95th** $387k. Intermediate percentiles (25th, 75th) are interpolated; the Sydney toggle scales by the ABS 2021 Census Greater Sydney / Australia median ratio (`1.19×`).
- **Dwelling prices:** [Cotality (formerly CoreLogic) HVI (Nov 2026)](https://www.cotality.com/) — Australia median dwelling **$867,834** (-8.5% from Apr 2026 peak), Sydney all dwellings **$1,153,298** (-11.9% from Feb 2026 peak), Sydney houses **$1,403,117** (-13.6% from ~$1.62M Feb 2026 peak), Melbourne dwellings **$767,581**. Exact upper-quartile/decile dollar cutoffs are paywalled, so the top two presets are marked as illustrative tiers.
- **Who is actually transacting:** [PropTrack](https://www.rea-group.com/) estimates a median-income household can afford roughly **10–11%** of homes sold in NSW. [PEXA](https://www.pexa.com.au/) found **26.5%–28.5%** (~1 in 4, $138B/yr) of residential purchases are all-cash with no mortgage. The [RBA Bulletin (May 2026)](https://www.rba.gov.au/) shows ~40% of Australia's 3.3M property investors sit in the top 20% of earners, while the [Productivity Commission](https://www.pc.gov.au/) estimates ~$120B/yr in intergenerational wealth transfers.
:::

## 2. Looking backwards: peak, pullback, and interest rates

TODO: write this — zooming out to see how high the peak got, why Australia kept climbing years after peer bubbles turned down, and the role of interest rates:
- Where did Australia and Sydney peak, and what year in the past does late 2026 correspond to? (Only unwinding back to ~2025-Q1 on OECD's quarterly index.)
- Supply & demand surge: Net Overseas Migration hit **538k (FY22–23)** and **429k (FY23–24)** against just **~175k** annual dwelling completions, while states remain structurally hooked on property taxes[^fiscal].
- Why it finally broke in 2026: **five RBA hikes** to **4.85%** + the **12 May 2026 Federal Budget** restricting negative gearing to new builds (with pre-budget grandfathering — creating a short-run tension between cooling prices and squeezing rental supply).
- And globally, the rate-hiking turn isn't just Australia: on **9 Dec 2026**, the US Federal Reserve (under Chair Kevin Warsh) hiked rates for the second time in three months to **4.00%–4.25%** and signalled more hikes in 2027.

<BubbleHistoryChart />

<PolicyRatesChart />

:::ai
**Historical context, rates & international caveats (verified December 2026):**
- **Historical curve:** Quarterly [OECD Analytical House Prices (`HPI_YDH`, 2015=100)](https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/) from 1980-Q1 through 2026-Q3, scaled to the [Demographia 2026 Edition](https://www.fcpp.org/wp-content/uploads/Demographia2026.pdf) Q3-2025 Median Multiple (**9.9×** Australia major markets; **14.0×** Sydney).
- **Where the 2026 pullback lands:** Australia's implied multiple peaked in **2026-Q1 (10.2×)** and eased to **9.6× in 2026-Q3** (-5.9%, lagging Cotality's -8.5% Nov 2026 drop by two months) — only unwinding back to **2025-Q1** levels, still roughly **2× the US (4.5×)** and nearly **2× the UK (5.2×)** or **Canada (5.4×)**.
- **Rates & the affordability paradox:** Thirty years of falling rates (from ~17% in 1990 to 0.1% in 2020–21) let buyers bid ever-larger income multiples for the same monthly repayment. With the RBA at **4.85%** (Dec 2026) and variable/short-fix mortgages transmitting hikes straight to households, lower sticker prices haven't yet lowered monthly repayments.
- **Methodology caveats:** Demographia covers 8 mostly Anglosphere countries (95 major markets) and measures median *houses* against median *households* without adjusting for unit mix or mortgage terms (variable in Australia vs 30-year fixed in the US). The `OECD Index` tab shows the raw un-anchored index across 7 countries.
:::

## 3. How housing swallowed the banking system

TODO: write this — the capital-allocation turn in the story:
- If you have capital in Australia, why take operational risk starting a 1–20 person business when property gets cheap leverage, favourable tax treatment, and lower bank risk weights?
- In 1990, banks mostly lent to businesses (**63%**) rather than housing (**24%**). Eighteen months after the 1999 50% CGT discount, housing overtook business (**April 2001**) and never looked back.
- Count all three housing buckets on domestic bank books (owner-occupiers + investors + residential land/apartment developers) and you hit **~66% strictly housing** — and **~76% all real estate** including commercial property (CBA is **70.5%** residential mortgages alone on its Australian book).
- Even after putting every US Fannie Mae / Freddie Mac securitised mortgage and US corporate bond back onto the ledger via **BIS economy-wide credit**, **Australia still ranks #1 in the developed world (64.8%)** — far ahead of Canada (~46%), the US (~48%), Germany (~36%), and Japan (~35%).
- Meanwhile, to start a small business in Australia you practically have to own a house first (~50% of SME loans are secured against residential property; unsecured loans pay a ~3% penalty)[^sme-china].

<CreditCrowdingChart />

:::ai
**Bank credit & capital crowding-out notes (verified December 2026):**
- **RBA Table D2 inversion:** Seasonally adjusted [RBA Table D2](https://www.rba.gov.au/statistics/tables/csv/d2-data.csv) (pub. 30 Nov 2026) shows housing climbing from **23.5%** of total private credit in Jan 1990 ($75B) to a peak of **64.2%** in Oct 2021, sitting at **60.7%** ($2,660B: 40.7% owner-occupier, 20.0% investor) in Oct 2026. Business credit fell from **63.2%** to **35.4%** ($1,553B). *(Caveat: large Australian corporates increasingly tap offshore debt and bond markets not captured in domestic credit aggregates, so D2 somewhat overstates the drop in total corporate borrowing.)*
- **Three-bucket domestic bank book (APRA MADIS Sep 2026 & QPE Jun 2026):** Across ~$3.98T in domestic non-financial bank lending, **owner-occupier mortgages (42.5%, $1.69T)** + **investor mortgages (20.6%, $818B)** + **residential development & land subdivisions (2.5%, $101.2B)** = **65.6% strictly housing**; adding non-residential CRE ($400.4B, 10.1%) brings **all real estate to 75.7%**. On new flows (ABS Lending Indicators Q3 2026), ~75–80% of household mortgages buy *existing* dwellings — and investor commitments plunged **-32.3% QoQ** ($36.5B → $24.7B) in Q3 2026, the sharpest drop since 2002.
- **Economy-wide international check (BIS `WS_TC`, Q2 2026):** Comparing raw commercial bank books makes the US look artificially tiny (18.8%) because ~66% of US mortgages sit in Fannie/Freddie/Ginnie MBS. Using BIS total private non-financial credit from *all* lenders (banks, MBS, corporate bonds), **Australia still sits #1 at 64.8%** household share, ahead of NZ (~56%), UK (~56%), US (~48%; strictly mortgages = 32.7%), Canada (~46%), Germany (~36%), and Japan (~35%).
- **Housing stock vs GDP:** [ABS Total Value of Dwellings (Sep Qtr 2026)](https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/total-value-dwellings/latest-release) puts Australia's residential stock at **$12.16T** (down from a **$12.77T** Mar 2026 peak) — roughly **4.1× nominal GDP** (~$3.0T). By comparison, total US residential real estate is ~**1.7× GDP** (Fed Z.1 owner-occupied $49.8T = 1.53×, plus ~$6T multifamily/investor). *(Note: comparing gross housing directly to ASX market cap ~$3.3T compares an unlevered gross asset to equity and double-counts the Big Four banks.)*
- **SME collateral gate:** [RBA Table D14 (Sep 2026)](https://www.rba.gov.au/statistics/tables/csv/d14-data.csv) shows **49.2% ($104.2B of $211.8B)** of small-business loans are secured against residential property, while **Rental, Hiring & Real Estate Services** is the #1 SME borrowing industry ($254.8B, 31.6%). Unsecured SME loans (<5% of stock) carry a **~300 bps** rate penalty linked to APRA APS 112 credit risk weights.
:::

## 4. Rent is the monster that ate everything

TODO: write this — bringing it down to the street level and the kind of economy Australia ends up with:
- Starting a nice 1–20 person local business is brutally hard when commercial leases carry 4.5–5.6% annual escalators, 3–6 month bank guarantees, and uncapped personal guarantees that put your family home on the line.
- Local high streets and everyday services increasingly tilt toward chains, franchises, and private-equity roll-ups (vets, childcare, dental, big pub groups) that have the balance sheet to absorb fixed rent and compliance.
- Meanwhile Australia's export economy sits at **#73 / 145** on Harvard's Atlas of Economic Complexity. To be fair on causality: **Dutch disease and tariff cuts did the early damage** (69% of the ECI drop happened in 1995–2010, and Japan kept #1 through its 1990 bubble) — but the housing monster then **locked capital out of the next wave of SMEs and tradables**.
- Fair pushback to acknowledge: rent (8–14%) isn't even the biggest P&L line in hospitality (wages 30–42% and COGS 31–39% are larger — though high residential rents push wages up too), and capital-light SaaS/tech sidesteps commercial leases entirely. The monster specifically eats physical, local small businesses.

<EconomicComplexityChart />

:::ai
**Economic complexity & small-business evidence (verified December 2026):**
- **Harvard Atlas of Economic Complexity:** In the [Harvard Growth Lab Dataverse series](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/XTAQMC) (`HS92` continuous methodology, 145 countries), Australia sits at **#73 in 2024** (`#74` on `HS12`, `#89` on `SITC`) — down **40 places from #33 in 1995** and **2nd-lowest in the OECD** (ahead of only Chile #84). Australia's raw 30-year ECI score drop (**-0.637**) is steeper than Norway (-0.518), Canada (-0.370), and NZ (-0.143). *(Causality caveat: 69% of that drop occurred in 1995–2010 alongside tariff dismantling and the mining boom; ECI also tracks physical goods, not services — yet Canada #35, Norway #40, and NZ #49 face the same goods-only bias. Academic support for credit crowding-out: **Cecchetti & Kharroubi (NBER 2018)** show credit booms disproportionately harm R&D-intensive sectors, and **Chakraborty, Goldstein & MacKinlay (RFS 2018)** show banks cut commercial lending during housing booms.)*
- **The ABS "non-employing illusion":** [ABS Counts of Australian Businesses (FY2025–26)](https://www.abs.gov.au/statistics/economy/business-indicators/counts-australian-businesses-including-entries-and-exits/latest-release) shows total businesses grew +85,130 (+3.1%), but **97.6% of net growth (+83,105)** was **non-employing** sole traders/trusts (+4.8% — boosted in part by NDIS solo support workers and gig contracting). Firms with **1–4 staff grew +0.1%** (+730), **5–19 staff grew +0.3%** (+783), and **28,127 surviving firms shrank from employing to 0 staff**.
- **20-year small-business shrinkage:** [ASBFEO](https://www.asbfeo.gov.au/small-business-data-portal) data shows small businesses (<20 staff) fell from **~40% of GDP (2006) to ~33% (2024–25)** and **~53% of private employment to 42%**. Roughly **43%** make no taxable profit, and **~75%** of full-time self-employed owners earn less than the average full-time wage.
- **Commercial rent, insolvencies & roll-ups:** Major regional mall landlords sit near full occupancy (Scentre/Westfield **99.8%**, Vicinity **99.6%**) with **4.5–5.6%** annual escalators, 3–6 month bank guarantees, and uncapped personal guarantees *(note: premier malls are tighter than some suburban strips, though Sydney CBD retail vacancy also sits low at ~4–5%)*. ASIC recorded **14,722 (FY24–25)** and **14,153 (FY25–26)** corporate insolvencies (amplified by $40.7B in post-COVID ATO small-business tax debt); CreditorWatch puts gross café/restaurant annual closures at **12.03%** (>1 in 8, though high churn meant net hospitality counts still ticked up ~1.3%). Roughly **25%** of vet clinics are PE/corporate-owned and **~70%** of childcare is for-profit — prompting the ACCC's [1 Jan 2026 mandatory merger regime](https://www.accc.gov.au/business/mergers-and-acquisitions/merger-reform) to add a 3-year creeping-acquisition rule targeting roll-ups.
- **Companion macro distortions:** Three raw commodities (iron ore, coal, LNG) made up **36.7%** of *all* Australian goods & services exports in 2025 (42.9% in 2024, DFAT); business R&D (**BERD**) has flatlined at **0.9% of GDP** (total GERD **1.69%** vs ~2.7% OECD average); **~80%** of net job growth in 2023–24 came from the non-market sector; and after enduring **7 straight quarters of negative real GDP per capita** in 2023–24 (longest since 1973), per-capita growth only barely turned positive in FY25–26 (**+0.8%**).
:::

## 5. Looking from the outside: the Chinese macro lens

TODO: write this — short, punchy perspective shift looking at Australia's housing monster from outside the Western bubble:
- Why Chinese analysts immediately recognise Australia's setup as **land finance + school-catchment capitalisation** (*土地财政* + *学区房*) rather than a market accident — and why, to savers sitting on RMB 160T of ~1% deposits after 40–50× Tier-1 prices, Sydney at 14× and >3% yield looks like a *yield upgrade* (creating a global bid under the pullback).
- Link out to two crisp non-paywalled pieces: Lowy Institute's [Asia's housing trap](https://www.lowyinstitute.org/the-interpreter/asia-s-housing-trap) (housing as retirement security & political lock-in) and IEEFA's [Australia's iron ore sector at a crossroads](https://ieefa.org/resources/australias-iron-ore-sector-crossroads-business-usual-or-time-embrace-green-iron) (how CMRG + Simandou are squeezing the mining rent that let Australia stay asleep).

:::ai
**How Australia's housing monster looks from China (verified December 2026):**

| Lens | China (Tier-1 / Post-2021) | Australia (2026) | Why it reframes the story |
| :--- | :--- | :--- | :--- |
| **Multiple & gross yield** | **40–50×** peak · **1.3–1.8%** yield | **14×** Sydney · **3.1–5.0%** yield | With **RMB 160T+** in ~1% deposits, Sydney looks like a yield upgrade & RMB hedge — putting a soft global floor under the pullback |
| **The fiscal engine** | Land sales (**RMB 8.7T → 4.9T**) + *学区房* (school catchments) | Stamp duty + land tax (**38.7%** of state tax, **$34–41B/yr**) | *"不是市场，是财政"* — Chinese economists read Australian housing as a fiscal machine, not a broken market |
| **Household leverage** | **~57–63%** of GDP (~140% of income) | **~114%** of GDP (~209% of income) | Australia enters its 2026 pullback with nearly double China's household debt load — and no administrative floor (*保交楼*) |
| **Both external rents** | **CMRG** (30% RMB BHP spot deal, Apr 2026) + **Simandou** (Jan 2026, →120Mtpa) · births **17.9M → 9.0M** | Iron ore (**80–85%** to China) + Intl. education (**$53.6B**, ~24% Chinese) | Australia hasn't been sleepwalking — it's been *paid to stay asleep*. Both external rents are now tightening simultaneously |

*(Meanwhile, China sits at **#10 on Harvard ECI** vs Australia **#73**, and Whyalla Steelworks' blast furnace shut permanently in Sep 2026.)*
:::

## Data pipeline notes

TODO: write this — brief note on how the offline dataset is built (`_scripts/build_data.ts` pulls 5 live official CSVs from OECD SDMX, RBA Table D2, Harvard Dataverse, BIS `WS_TC`, and BIS `WS_CBPOL` into the ~280 KB `data.json` checked into this post folder; every chart has an `Inspect data` drawer and CSV export).

## References & further reading

:::ai
### Datasets & primary sources (verified December 2026)

| Dataset / Source | What it provides | Vintage / Scope | Raw vs derived |
| :--- | :--- | :--- | :--- |
| [OECD Analytical House Prices (`HPI_YDH`)](https://sdmx.oecd.org/public/rest/data/OECD.ECO.MPD,DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES,1.0/) | Quarterly price-to-income index (`2015 = 100`) for Australia + 6 OECD peers | 1980-Q1 to 2026-Q3 | Live SDMX CSV via `_scripts/build_data.ts`; also scaled to Demographia Q3 2025 for the `×` view |
| [BIS Central Bank Policy Rates (`WS_CBPOL`)](https://data.bis.org/) | Monthly official central bank policy rates across AU, US, UK, CA, NZ, Euro area, Japan | 1990-01 to 2026-12 | Live BIS SDMX CSV + verified Dec 2026 RBA (4.85%) & US Fed (4.00–4.25%) decisions |
| [RBA Table D2 (`d2-data.csv`)](https://www.rba.gov.au/statistics/tables/csv/d2-data.csv) & [Table D14](https://www.rba.gov.au/statistics/tables/csv/d14-data.csv) | Seasonally adjusted private-sector credit (1990–Oct 2026) & SME residential-collateral share (49.2%) | Pub. 30 Nov 2026 | Live CSV via `_scripts/build_data.ts` (pre/post-2019 EFS spliced) |
| [APRA MADIS](https://www.apra.gov.au/monthly-authorised-deposit-taking-institution-statistics) & [APRA QPE](https://www.apra.gov.au/quarterly-authorised-deposit-taking-institution-property-exposure-statistics-june-2026-highlights) | Domestic bank loan books across owner-occ, investor, residential dev ($101.2B), and CRE ($400.4B) | Jun–Sep 2026 | Directly reported domestic ADI figures (~$3.98T non-financial lending) |
| [BIS Total Credit (`WS_TC`)](https://data.bis.org/) | Economy-wide household vs non-financial corporate credit (% GDP) from *all* lenders (banks, MBS, bonds) | 2026-Q2 | Live BIS SDMX CSV via `_scripts/build_data.ts` |
| [Harvard Growth Lab Atlas of Economic Complexity](https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/XTAQMC) | Annual ECI scores & global rankings (`HS92`, `HS12`, `SITC`) across 145 countries | 1995 to 2024 | Live Dataverse CSV (`growth_proj_eci_rankings.csv`) via `_scripts/build_data.ts` |
| [Demographia (2026 Ed.)](https://www.fcpp.org/wp-content/uploads/Demographia2026.pdf), [Grattan (May 2026)](https://grattan.edu.au/news/what-do-australians-earn-and-own-grattan-institutes-2026-budget-cheat-sheet-has-the-answers/), [Cotality HVI](https://www.cotality.com/) | Median multiples (Q3 2025), HILDA household income percentiles (2026 AUD), Nov 2026 dwelling medians | 2025–2026 | Directly reported; P25/P75 interpolated; upper-quartile/prestige presets flagged illustrative |
| [ABS Dwellings](https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/total-value-dwellings/latest-release), [ABS CABEE](https://www.abs.gov.au/statistics/economy/business-indicators/counts-australian-businesses-including-entries-and-exits/latest-release), [ABS Lending Indicators](https://www.abs.gov.au/statistics/economy/finance/lending-indicators/latest-release), [ASBFEO](https://www.asbfeo.gov.au/small-business-data-portal) | $12.16T residential stock, business counts by size (FY25–26), Q3 2026 loan flows (-32.3% investor), SME GDP share | 2006–2026 | Directly reported |

### Further reading & discussions

**Canada, Asia & global parallels:**
- **Garth Turner (*Greater Fool*, Canada):** [Tax attack](https://www.greaterfool.ca/2026/05/13/tax-attack/) (13 May 2026), [Something wicked this way comes](https://www.greaterfool.ca/2026/05/23/something-wicked-this-way-comes/) (23 May 2026), and [Rusting in place](https://www.greaterfool.ca/2026/05/04/rusting-in-place/) (4 May 2026).
- **Lowy Institute (*The Interpreter*):** [Asia's housing trap](https://www.lowyinstitute.org/the-interpreter/asia-s-housing-trap) — property as retirement security and political paralysis across Asia and Australia.
- **IEEFA:** [Australia's iron ore sector at a crossroads](https://ieefa.org/resources/australias-iron-ore-sector-crossroads-business-usual-or-time-embrace-green-iron) — CMRG buyer consolidation and Simandou reshaping Australia's mining windfall.

**Australian housing data & policy:**
- **Tarric Brooker (`@AvidCommentator`):** [The Aussie Property Report](https://ozproperty.substack.com/) & [X (@AvidCommentator)](https://x.com/AvidCommentator) — weekly Australian housing charts on borrowing capacity, deposit walls, and downturn velocity.
- **MacroBusiness:** [macrobusiness.com.au](https://www.macrobusiness.com.au/) — Cotality daily index tracking, mortgage-servicing shares (~54.5% of median income in Sydney), and net overseas migration vs dwelling completions.
- **Grattan Institute:** [More homes, better cities](https://grattan.edu.au/report/more-homes-better-cities/) (Nov 2025) — the zoning/supply case (80% of residential land within 30 km of Sydney's CBD capped at ≤3 storeys).
- **Cameron Murray:** [Fresh Economic Thinking](https://www.fresheconomicthinking.com/) — heterodox counterweight arguing credit, yields, and investor tax cycles drive timing more than zoning alone.
- **Productivity Commission:** [Creating a more dynamic and resilient economy](https://www.pc.gov.au/inquiries/completed/dynamic-economy) — on declining business dynamism, market concentration, and Australia's productivity slowdown.

**Hacker News threads:**
- [Priced out of home ownership](https://news.ycombinator.com/item?id=40490610) (May 2024, 1,245 comments) — broad Australia/Canada/NZ/UK/US comparison across zoning, credit, and migration.
- [US will ban Wall Street investors from buying single-family homes](https://news.ycombinator.com/item?id=46531068) (Jan 2026, 1,140 comments) — deep Australian subthreads on negative gearing, equity recycling, and marginal-bidder price discovery.
- [What happens when housing prices go down?](https://news.ycombinator.com/item?id=44634266) (Jul 2025, 333 comments) — wealth effects, lock-in, and deflation mechanics.
- [Once Australia's second priciest city, Melbourne has become more affordable](https://news.ycombinator.com/item?id=45807794) (Nov 2025) — Victoria's investor land tax + greenfield supply as a live natural experiment.
:::

[^greaterfool]: Garth Turner's long-running Canadian real estate bear blog [greaterfool.ca](https://www.greaterfool.ca/) watched Australia hit the same wall in 2026 across three sharp posts: [Tax attack](https://www.greaterfool.ca/2026/05/13/tax-attack/) (written the day after Australia's May 2026 budget overhaul of negative gearing & CGT), [Something wicked this way comes](https://www.greaterfool.ca/2026/05/23/something-wicked-this-way-comes/) (on the RBA hiking ahead of peers), and [Rusting in place](https://www.greaterfool.ca/2026/05/04/rusting-in-place/) (on why Australia's downsizer super scheme hasn't freed up suburban homes).

[^fiscal]: Why hasn't any government fixed this in 30 years? State budgets rely on stamp duty for **24.5% of all state tax revenue** ($34.4B in FY24–25, est. $40.7B in FY25–26, ABS; **38.7%** combined with land tax), the family home is exempt from CGT and the Age Pension assets test, and roughly two-thirds of households are owners. Every tier of government is structurally long nominal house prices.

[^sme-china]: Locking SME finance behind residential property isn't an inevitable law of expensive housing — it's a policy choice. Contrast China's **普惠小微贷款** (inclusive micro & small-business lending) push, which reached **RMB 38.5–38.9 trillion** in 2026 via targeted policy banks and credit guarantees, versus Australia's APRA APS 112 risk weights that reward residential mortgages over cash-flow SME loans.
