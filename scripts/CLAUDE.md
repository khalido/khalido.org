# scripts/

Standalone data-fetching scripts for **shared** site datasets (consumed by multiple routes or browser agent tools). Run manually or in CI — not on every site build.

## Where data goes

- **Post- or route-specific data (preferred for most charts):** colocate it right inside the post folder (`content/posts/<slug>/data.json` + `_scripts/build_data.ts`) or route folder and import it directly as a Vite JSON module inside your `.svelte` component. Zero runtime `fetch()`, bundled cleanly with the lazy chart chunk.
- **Shared datasets (`static/data/<topic>/`):** only for JSON read by multiple pages or agent tools (e.g. `static/data/oil/*` used by `/data/oil` and `/tools/agent-test`, `static/data/market/market.json` used by `market-quotes.ts`).

## Usage

```bash
# Fetch oil/gas price data from FRED API
FRED_API_KEY=your_key npx tsx scripts/fetch-fred.ts

# Refresh market quotes & headlines (no API key needed)
npx tsx scripts/fetch-market.ts

# Refresh oil/energy RSS headlines (no API key needed)
npx tsx scripts/fetch-oil-news.ts
```

## Rules

- Scripts here write to `static/data/<topic>/` so the JSON is served at `/data/<topic>/<file>.json`
- Handle missing values (FRED uses `"."` for missing) — convert to `null`
- Include a `fetchedAt` timestamp in the output JSON
- API keys come from environment variables, never hardcoded
- Keep output JSON small — daily data for 5 years is ~15 KB
