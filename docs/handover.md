# Handover — 2026-12-08

## Where things stand

- Personal site — blog posts, links, TILs, data stories, interactive tools. Astro 7.4 + Svelte 5.60 + Tailwind v4 + MDX, hosted on GitHub Pages. Writing policy: the human writes all published prose; AI content must be marked with `:::ai` blocks, date-stamped and verified.
- Completed (2026-12-08):
  - Added `AGENTS.md -> CLAUDE.md` relative symlink.
  - Upgraded `astro` 7.4.14, `@astrojs/mdx` 8.1.6, `@astrojs/svelte` 9.1.6, `astro-embed` 0.14.0, `svelte` 5.60.2, `bits-ui` 2.24.0, `tailwindcss` 4.3.5, `layerchart` 2.16.0, `svelte-streamdown` 5.1.1 (routed `AgentChat.svelte` through `src/components/Markdown.svelte` + `@source` in `global.css`), and declared direct `@astrojs/markdown-satteri`, `satteri`, and `@astrojs/markdown-remark` deps. Held `typescript` (6.x), `@earendil-works/pi-*` (0.80.x), and `yahoo-finance2` (3.x).
  - Built reusable HTML-in-Canvas primitive (`src/lib/html-in-canvas.ts` + `src/components/DrawableCanvas.svelte`) using Chrome 157+ `<canvas content="drawable">` + `drawElementImage` with seamless DOM overlay fallback.
  - Built `/tools/models` (`src/lib/models-catalog.ts` + `src/pages/tools/models/_ModelsExplorer.svelte`) and enriched `src/lib/agent/openrouter-models.ts` (cache pricing, open weights, HuggingFace ID, knowledge cutoff) — merges Vercel AI Gateway (531) + OpenRouter (471) with live `/endpoints` provider ranking, call/monthly cost estimator, newer-in-line detection, and HN Algolia threads/comments.
  - Built `/tools/transcribe` (3 browser ASR engines: `@huggingface/transformers` v4, `parakeet.js`, `@moonshine-ai/moonshine-js`; Live streaming vs Record full-context toggle, research-backed per-model chunking windows, RMS-dip Moonshine splitting, fixed Moonshine `<1s` zero-token bug and Parakeet `transcribeLongAudio` `text` field bug, file drop + click-to-seek word timestamps + model comparison runs).
  - Upgraded `/tools/sydney-clock` (pure NOAA solar engine in `src/lib/solar.ts`, animated With DST / No DST morph, opt-in 1-city compare with Karachi/London/NY/SF/Tokyo + city search, anti-collision callouts, year-wrap bracket), `/tools/timezone-converter` (24h sky overlap scrubber + swap + quick city presets + fixed half-hour overlap math), and `/tools/word-counter` (Svelte 5 runes + reading/token stats).
  - Verified full build (174 pages) and visually tested all updated tools in `agent-browser` (desktop + 390px phone, zero console errors).

## Next

- Test `/tools/transcribe` in Chrome 157+ with live mic / an audio file (and confirm native HTML-in-Canvas badge activates — `agent-browser`'s local Chromium is still on 148).
- Watch for community `onnx-community/cohere-transcribe-2.0-nano-ONNX` + Transformers.js `cohere_asr_v2` support to add Cohere Transcribe 2 Nano as a drop-in model entry in `src/pages/tools/transcribe/_models.ts`.
