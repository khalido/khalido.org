# khalido.org

Personal website — blog posts, notes/links, books, recipes, data stories, and interactive browser tools. Built with SvelteKit 3, Svelte 5, Tailwind CSS v4, LayerChart 2, and Cloudflare Workers (`@sveltejs/adapter-cloudflare` v10).

## Writing Policy

**The human writes all published prose.** LLMs assist with code, scripts, charts, data analysis, proofreading, and research — but never generate narrative content published under the author's name. Use `TODO: write this` as placeholder for content sections. When asked to help with a blog post, research the topic, suggest structure, provide data — but leave the writing to the human.

AI-generated explanatory text (research summaries, technical context, tool landscapes) must be visibly marked with an `:::ai` container directive — faint background + "AI" badge, full markdown inside (links, lists, bold, tables):

```
:::ai
The AI-written explanation, in normal markdown.
:::
```

**Writing `:::ai` blocks** (rules for AI assistants adding content):
- Supplement, never replace — the human's argument stays in their voice; blocks add verifiable context the human asked for
- Verify concrete claims (papers, numbers, acquisitions) against sources before they land, and link them
- Date-stamp time-sensitive claims ("announced March 2026") so blocks age visibly; append *(Claims verified <month year>.)* on an update pass
- AI blocks are updatable by AI — refreshing stale claims in an existing block is encouraged; keep blocks tight
- Syntax: `:::ai` and closing `:::` each on their own line, blank line before the block
- Exception: to show literal model output as an exhibit (raw syntax visible, transcript-style), use a code fence — ```` ```text ````, or the legacy ```` ```ai ```` which still renders with AI styling but treats content as plain text

Markdown renders single newlines as `<br>` (Obsidian/GitHub style, via `remark-breaks` in `src/lib/content-kit/markdown.ts`) — no need for trailing double-spaces.

## Content Layout (`content/`)

Content is loaded at build/dev time by our internal `src/lib/content-kit/` library (`import.meta.glob` + Zod v4 schemas in `src/lib/content.config.ts`) across four drawers:

```
content/
├── posts/        # Long-form posts, essays, dev writeups, data stories (/posts/<slug>)
├── notes/        # Short asides, TILs, links, quotes (/notes/<slug>)
├── books/        # Book reviews with author & rating (/books/<slug>)
└── recipes/      # Recipes (/recipes/<slug>)
```

- **Flat files or folder-per-post**: Both `content/posts/my-post.md` and `content/posts/my-post/index.md` work identically. Use a folder when a post has colocated interactive charts or scripts.
- **Drafts**: Set `draft: true` in frontmatter until the human is ready to publish. Drafts are visible in `npm run dev` and excluded from production builds, RSS, `/llms.txt`, and `/search-index.json`.
- **Frontmatter**: Validated with Zod v4 (`src/lib/content.config.ts`). Common fields: `title`, `date`, `updated`, `summary`, `tags`, `draft`. Notes also support `kind` (`note` | `link` | `quote`), `link`, `via`, `viaTitle`, `quoteSource`, `quoteSourceUrl`. Books support `author`, `rating`.
- **Footnotes → Margin Sidenotes**: Standard GFM footnotes (`[^id]` + `[^id]: ...`) automatically render as Paper Mono right-margin sidenotes on desktop (`Sidenotes.svelte`) and tap-to-expand inline cards on mobile, paired with a compact left-rail auto-shrinking `TOC.svelte`.

### Embedding interactive components in Markdown

Our `content-kit` pipeline supports two ways to embed Svelte components inside plain `.md` files (no `.mdx` extension needed):

1. **Global registered embeds** (`src/lib/components/embeds.ts`) — use PascalCase self-closing tags directly in markdown:
   ```markdown
   <CodeRunner code={`const data = [1, 2, 3]; console.log(data.reduce((a, b) => a + b));`} />
   ```
   Or fenced runnable blocks: ```` ```js run title="Demo" ```` — renders as an interactive `CodeRunner` while remaining valid markdown in Obsidian.
2. **Colocated post components** — put `_ChartName.svelte` (and optional `data.json`, `_scripts/build_data.ts`) in the post's own folder:
   ```
   content/posts/<slug>/
   ├── index.md
   ├── data.json
   ├── _scripts/build_data.ts
   └── _ChartName.svelte
   ```
   Embed `<ChartName />` directly in `index.md` (`content/posts/**/_*.svelte` is auto-discovered by `src/lib/components/embeds.ts`).

### Adding a live code block (`CodeRunner`)
- Built-in globals (no imports needed): `Plot`, `csvParse`, `tsvParse`, `autoType`, `Inputs`
- Return a DOM element for charts: `return Plot.plot({...})`
- `console.log()` output appears in a dark panel below
- `Inputs.slider(min, max, {value, label, step})`, `Inputs.select(options, {label})`, `Inputs.checkbox({label, value})`, `Inputs.text({label, placeholder})` — interactive controls that re-run the code block on change
- Props: `collapsed` (hide code, show output), `title`, `caption`

### Adding a link or aside note
```yaml
---
date: 2026-12-10
kind: link
link: https://example.com
tags: [topic]
draft: true
---
Commentary goes here.
```
Files go in `content/notes/` named `YYYY-MM-DD-slug.md` (sorted chronologically on disk; `content.config.ts` strips the date prefix for `/notes/<slug>` URLs and asserts it matches frontmatter `date`). Title is optional (falls back to first sentence). When drafting a link note (`draft: true`), include 2–3 verbatim candidate blockquotes with source permalinks below `TODO: write this` so the author can pick and trim. See `docs/obsidian-link-clipper.md` for the capture workflow.

### Reviewing a blog post

Use `/review-post path/to/post.md` when the human has finished a draft and wants feedback. The skill spawns parallel subagents for speed:

1. **Proofread** — typos, grammar, repeated phrases, broken links/markdown
2. **Research check** — verify claims against expert consensus, find contradicting evidence, flag unsourced assertions
3. **Simulated reactions** — 20-30 realistic HN/Reddit comments covering genuine engagement, criticism, skepticism, and expert perspectives
4. **Steel-man the opposite** — argue against the post's thesis as convincingly as possible, independently (no shared context with other steps)
5. **Synthesize** — structured summary of all findings, organized by severity

**Never rewrite prose or suggest alternative phrasing.** Flag problems, present counter-arguments, surface what the author missed — then let the human decide what to act on.

## Releases

`CHANGELOG.md` (Keep a Changelog format, CalVer `vYYYY.MM.DD`) tracks changes to the
site itself — not blog content (RSS covers that). When making notable site changes,
add a line under `## [Unreleased]`. Use `/release` to cut a release: it rolls
Unreleased into a dated section, tags, and publishes a GitHub release with approval.

## Commands

| Command | Action |
| :--- | :--- |
| `npm run dev` | Dev server (Vite + Cloudflare Vite plugin) |
| `npm run check` | `svelte-kit sync` + `svelte-check` TypeScript/Svelte typecheck |
| `npm run build` | Production build to `.cloudflare/output/v1` |
| `npm run preview` | Preview built Worker locally on port `4173` |
| `cf deploy` | Deploy `.cloudflare/output/v1` to Cloudflare Workers |
| `FRED_API_KEY=xxx npx tsx scripts/fetch-fred.ts` | Fetch oil/gas/CPI data to `static/data/` |

## Quick Queries

```bash
# List all draft posts
grep -rl 'draft: true' content/

# List all published entries (non-draft)
grep -rL 'draft: true' content/ --include='*.md'

# Count entries per drawer
for d in posts notes books recipes; do echo "$d: $(find content/$d -name '*.md' | wc -l)"; done

# Find entries by tag
grep -rl 'tags:' content/ -A5 | grep 'python'

# Find entries mentioning a topic
grep -rl 'keema\|kebab' content/
```

## Search (`Fuse.js` 7.6 + `#tag` filtering)

- `/search-index.json` (`src/routes/search-index.json/+server.ts`, prerendered) emits `{ docs, tags }` with markdown-stripped full body text across published posts, notes, books, recipes, and non-test tools.
- `src/lib/search.ts` runs lazy-loaded `Fuse` (`useTokenSearch: true`, `tokenMatch: 'all'`, Myers bit-vector fuzzy matching, `includeMatches: true`) with inline `#tag` filters, partial `#prefix` autocomplete, and XSS-safe highlighted snippets.
- Mounted globally via `⌘K` / `Ctrl+K` / `/` (`src/lib/components/SearchModal.svelte`, mounted in `src/routes/+layout.svelte`, with initial `/?q=` support scoped strictly to `/`).

## Agent-facing site (`llms.txt` + `/feed.json` + markdown twins)

- `/llms.txt` — llmstxt.org-format index of all published entries (title, date, summary, tags), built by `src/routes/llms.txt/+server.ts`. Excludes drafts.
- `/feed.json` — prerendered public JSON index (`src/routes/feed.json/+server.ts`) of the whole published site (`post`, `link`, `aside`, `book`, `recipe`, `tool`) for `khalido.dev` and other consumers (kebab-case tags, `<= 240` char plain-text `note`). Excludes `draft: true` and `unlisted: true`.
- Every markdown entry has a clean `.md` twin (`/posts/<slug>.md`, `/notes/<slug>.md`, `/books/<slug>.md`, `/recipes/<slug>.md`). Point an agent at the `.md` URL for clean text.
- **URL stability is a non-goal**: this blog is written for the author's own thinking; broken inbound links are acceptable. Don't add redirects when posts move.

## Design & Product Principles

- **Quiet, readable typography**: Unified `42rem` (`max-w-2xl`) reading column + `15.5rem` right rail across homepage, articles, `/about`, and archive pages. Full article `.prose` is `17px` (`line-height: 1.68`) with classic ink-blue (`#1d4ed8`) underlined links; `.prose-sm` (`14px`) for inline stream notes. No `#` prefix on visible tags (`#tag` stays keyboard filter syntax in `⌘K` search only).
- **Browser-first, zero-backend default**: Offload compute, WASM, and ML inference to the user's browser; lazy-load heavy runtimes (Pyodide, Transformers.js, DuckDB) on explicit click so normal reading pages pay zero extra bytes.
- **Keep the front page in the human's voice**: Strip `:::ai` blocks from homepage inline notes (full `:::ai` stays on `/notes/<slug>`). Prefer one clean global search trigger (`⌘K` / `/`) over duplicate search bars or marketing chrome.
- **Strict draft isolation**: `draft: true` entries and colocated draft post components must never leak into `/feed.json`, `/llms.txt`, `/rss.xml`, `/search-index.json`, or production `_app/immutable/chunks/`.
- **Prove it works before calling done**: Run `/verify` (or `npm run check && npm run build`, draft-leak check, and live browser check on affected routes) rather than trusting build output alone.

## Guidelines

- **Don't install packages** without asking
- **Don't upgrade packages** without asking
- **Don't write prose** for the human (see Writing Policy above)
- **Comment the why in post visualizations**: In colocated `_*.svelte` demos, charts, and data scripts, add brief, pithy comments on non-obvious algorithm choices, trade-offs, and invariants (skip comments that restate the obvious) so the author can read and understand every decision
- **Interactive post & visualization craft**:
  - **Every viz must earn its space**: a chart or interactive widget must carry the argument and let the author write *less*, never decorate what one sentence already says
  - **User drives the action**: never auto-play "on rails" — wait for a click/drag (pre-seed statically if needed so initial load isn't blank)
  - **Mobile-friendly controls**: place primary interactive controls *below* the visual so thumbs don't cover it; set `touch-action: manipulation` on buttons; only apply `touch-none` on a canvas when actively in a draw/drag mode (never trap page scroll); use `setPointerCapture(e.pointerId)` on pointer drags
  - **Performance & zero layout shift**: prefer CSS/SVG/WAAPI over `requestAnimationFrame` unless painting a canvas; pause rAF offscreen via `IntersectionObserver`; lock widget dimensions with `aspect-ratio` and reserve height for dynamic alerts; scale canvas by `devicePixelRatio`, listen for DPR changes via `matchMedia`, and redraw immediately on resize; check colorblindness/contrast in Chrome DevTools
- **Fetching X/Twitter posts & threads**: use the local `ko x` CLI (`ko x post <url>` or `ko x search --long "conversation_id:<id> from:<user> to:<user>"`) rather than scraping X HTML
- Prefer editing existing files over creating new ones
- Follow Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`) and SvelteKit 3 conventions (`#lib/...` subpath imports, `resolve()` from `$app/paths`, `page` from `$app/state`, `cloudflare.config.ts`)
- Run `svelte-autofixer` on edited Svelte components and `/verify` (`npm run check && npm run build` + leak/browser check) before committing
- Keep `khalido.org` DNS / `main` cutover gated on explicit human approval
- For migration and architecture notes, see `docs/sveltekit-migration.md` and `docs/architecture.md`

## Key Learnings

### When to use CodeRunner vs a colocated Svelte component

| Use case | Approach |
| :--- | :--- |
| Quick chart in a post or note | **CodeRunner** (`js run` fence or `<CodeRunner collapsed />`) |
| Teaching code / data exploration | **CodeRunner** (visible, editable) |
| Polished Economist-style chart, multi-tab explorer, resize handling | **Colocated `_Chart.svelte`** using LayerChart 2 inside `content/posts/<slug>/` |
| Standalone interactive utility | **Tool route** under `src/routes/tools/<slug>/` |

### Where data goes

- **Shared static JSON for tools/routes**: `static/data/<topic>/` — served at `/data/<topic>/...`
- **Post-specific JSON for colocated components**: `content/posts/<slug>/data.json` — imported directly as a Vite JSON module inside `_Chart.svelte` (zero runtime fetch, bundled cleanly)
- **Fetch scripts**: `scripts/` for shared site data, or `content/posts/<slug>/_scripts/` for post-specific data pipelines. Run manually, not on every build. For Python post scripts, use PEP 723 `uv` inline scripts (`#!/usr/bin/env -S uv run --script` + `# /// script` header) so dependencies stay self-contained without a repo-level `.venv` or `pyproject.toml`.

### Typography, Shiki & LayerChart 2

- **Paper Mono**: Self-hosted `static/fonts/PaperMono-Variable.woff2` (preloaded in `+layout.svelte`), wired to `--font-mono` in `src/routes/layout.css` for code blocks, sidenotes, and SVG chart labels.
- **Shiki code blocks**: Highlighted at build time in `src/lib/content-kit/markdown.ts`, styled via `pre.shiki`, with quiet hover `Copy` buttons attached in `ArticleLayout.svelte`.
- **LayerChart 2.x `BarChart` per-bar colors**: `c={(d) => '#hex'}` does NOT override default black bars because `BarChart` passes `cRange` and `strokeWidth={1}`. Always pass `c="groupKey"`, explicit `cDomain`, explicit `cRange`, and `props={{ bars: { strokeWidth: 0, radius: 2 } }}`.

## Tools (`src/routes/tools/`)

Tools are standalone interactive SvelteKit routes registered in `src/lib/tools.ts`.

### Adding a new tool

1. Create `src/routes/tools/<slug>/+page.svelte` (set `export const prerender = true` in `+page.ts` if purely client/static)
2. Register metadata (`slug`, `name`, `description`, `tags`, optional `test: true`, optional `fullWidth: true`) in `src/lib/tools.ts`
3. If the tool needs an API key, use `getKey("provider")` from `#lib/keystore.ts`

### Available UI & AI libraries

- **[Bits UI](https://bits-ui.com)** (`bits-ui`) — headless accessible Svelte 5 components (`Command`, `Toggle`, `ToggleGroup`, `Combobox`, `Dialog`, `Popover`, `Tabs`, etc.)
- **[svelte-streamdown](https://github.com/nicholascostadev/svelte-streamdown)** — streaming markdown renderer for LLM output
- **[LayerChart 2](https://next.layerchart.com)** (`layerchart`) — Svelte 5 native charts (`AreaChart`, `LineChart`, `BarChart`, `PieChart`, composable primitives). Needs a sized container (`style="height: 320px"`). Preferred for dedicated charts; Observable Plot stays for `CodeRunner`.
- **pi-ai / pi-agent-core** (`@earendil-works/pi-ai`, `@earendil-works/pi-agent-core`) — browser-side agent runtime used in agent tools (`src/lib/agent/openrouter-models.ts`, `src/lib/agent/tools/*`, `src/lib/components/AgentChat.svelte`).

### Cloudflare Workers deployment

- Configured via `cloudflare.config.ts` (`@cloudflare/config/public`) + `@sveltejs/adapter-cloudflare` v10 (`@cloudflare/vite-plugin` v2).
- Static pages, RSS, `llms.txt`, `.md` twins, and `/search-index.json` are prerendered; dynamic server routes and API proxies run on Cloudflare Workers.
- Local runtime types are generated into `.cloudflare/types/index.d.ts` by `@cloudflare/vite-plugin` and referenced in `tsconfig.json`.
