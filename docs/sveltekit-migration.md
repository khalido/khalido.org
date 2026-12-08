# Migrating `khalido.org` to SvelteKit 3 + Cloudflare Workers

Design note & migration inventory (Dec 2026) exploring a move from **Astro 7 + Svelte 5 on GitHub Pages** to **all-in SvelteKit 3 on Cloudflare Workers**, alongside making the site a more interactive home for tools, Simon Willison–style asides/quotes/links, and rich post enhancements (like a recipe multiplier).

---

## 1. The Honest Verdict: Is It Worth It?

**If `khalido.org` were staying purely a blog with standalone static tools, no.** Astro 7 + `@astrojs/cloudflare` already supports Cloudflare Workers Static Assets, Better Auth, `/api/*` proxies, recipe sliders, and Simon-style asides with zero rewrite cost (see `docs/cloudflare.md`).

**Where SvelteKit 3 genuinely pays off for you:**
1. **One stack across everything you build.** `khalido.dev` and your new client apps are already on SvelteKit 3 + Svelte 5. Making `khalido.org` your personal SvelteKit 3 sandbox means every experiment — Remote Functions, Async Svelte, HTML-in-Canvas, LayerChart, Bits UI, DuckDB-WASM — feeds directly into your consulting stack instead of living in an Astro-island detour.
2. **No more island boundary friction.** Right now every Bits UI / LayerChart / Observable Plot / canvas tool hides behind `client:only="svelte"`, `_`-prefixed files, zero server props, and full page reloads. In SvelteKit 3, layouts, tools, and posts share one router — so a loaded WebGPU ASR model, a DuckDB worker, a persistent agent side panel, or a kitchen wake-lock stays alive cleanly across navigations.
3. **Surprisingly small rewrite surface.** A full audit of the repo shows you've *already* built almost all interactivity in Svelte 5:
   - **20 / 20 `.svelte` files have zero Astro imports** (19/20 already runes; only 27-line `AocLink.svelte` uses `export let`).
   - **Only 3 `.mdx` files in the entire repo actually import Svelte components** (`coderunner.mdx`, `adventofcode2024/index.mdx`, `data/oil/index.mdx`). The other 2 `.mdx` files are plain markdown.
   - **`astro-embed` is unused by every post** (0 occurrences).
   - **`satteri` (`^0.11.7`) is standalone and framework-agnostic**, so your exact `softBreaks` + `:::ai` directive plugins port straight over.
   - **Only 29 `.astro` files exist** — and 12 of those are 8-line tool page shells.
4. **Cloudflare Workers bonus over GitHub Pages:** Prerendered blog HTML, `.md` twins, `/llms.txt`, and static JSON serve from **Cloudflare Workers Static Assets** ($0, unmetered, zero Worker invocations), while `/api/*` and SvelteKit Remote Functions run on your existing $5/mo Workers plan + Cloudflare DNS. You also unlock custom `_headers` if a heavy WASM tool (like multi-threaded DuckDB-WASM) ever wants `COOP`/`COEP`.

**Rule of thumb:** Do the framework + Workers migration **first as a clean 1:1 port**, then layer on the fun new features (asides/quotes, recipe slider, smart search, auth) once the new foundation is live. Mixing a framework rewrite with five new features is how weekend migrations drag on for a month.

---

## 2. Exact Migration Inventory

| Area | Current (`khalido.org`) | Target (SvelteKit 3) | Effort |
| :--- | :--- | :--- | :--- |
| **Content (`.md`)** | 99 `.md` + 2 plain `.mdx` (`Opencode AI Agent 101.mdx`, `iran_2026.mdx`) | Keep in `src/content/` untouched; render at build/prerender via **standalone `satteri` + `shiki`** | Low |
| **Interactive posts (`.mdx`)** | Only 3 files (`coderunner.mdx`, `adventofcode2024/index.mdx`, `data/oil/index.mdx`) | **`mdsvex` 1.x** (`.svx`, newly rewritten for Svelte 5) for interactive markdown posts, or dedicated `+page.svelte` routes | Low |
| **`.svelte` components** | 20 files (12 tools, 6 shared, 1 oil chart, 1 AoC link) | Port 1:1 (update alias paths to `#lib/*`; convert 1 line in `AocLink.svelte`) | Trivial |
| **`.astro` layouts & UI** | 2 layouts (`BaseLayout`, `BlogPost`) + 7 components (`BaseHead`, `Breadcrumbs`, `ContentList`, `Footer`, `FormattedDate`, `TOC`, `TagCloud`) | Rewrite as Svelte 5 components (`+layout.svelte`, `BlogPost.svelte`, reactive `ContentList.svelte`, `TOC.svelte`) | Medium |
| **Routes & endpoints** | 8 content pages + 12 tool shells + 3 endpoints (`[...id].md.ts`, `llms.txt.ts`, `rss.xml.js`) + sitemap | `src/routes/**` with subtree `prerender = true` + prerendered `+server.ts` endpoints | Medium |
| **Static assets & scripts** | `public/` (`CNAME`, fonts, `data/*.json`) + 3 `scripts/fetch-*.ts` | Move `public/` → `static/`, drop `CNAME` on Workers, update `"public"` → `"static"` in 3 fetch scripts | Trivial |

### Specific Gotchas Found in the Audit
1. **Don't compile all 99 `.md` files with `mdsvex`:** 3 legacy posts contain raw `<script>` tags (`building_this_blog.md`, `Opencode AI Agent 101.mdx`, `code/astro-blogging/index.md`) and 2 have unescaped `{...}` outside code fences (`astro-blogging/index.md`, `dev/google-ml-best-practice.md`). Running them through the Svelte compiler will choke. Keep plain `.md` on `satteri` + `{@html}`.
2. **Obsidian filenames with spaces/caps:** 15 files rely on Astro's `glob()` slugification (spaces → `-`, lowercased, `/index` stripped, plus `the-naked-dont-fear-the-water.md.md`). Replicate the ~5-line slugifier in the content loader (or normalize filenames since URL stability is a non-goal).
3. **Colocated image:** Only 1 active post has a working colocated image (`src/content/blog/code/files/opencode.png` referenced by `Opencode AI Agent 101.mdx`) — move to `static/img/` or resolve via Vite import.
4. **Slashless URLs + `.md` twins + `/data/oil` collision:** `/blog/foo` (`foo.html`) must pair with `/blog/foo.md`, and `/data/oil` (`oil.html`) coexists with `/data/oil/*.json`. Set `trailingSlash: 'never'` in SvelteKit 3 and `html_handling: 'drop-trailing-slash'` in `wrangler.jsonc`.
5. **SPA listener cleanup:** `TOC.astro` and `ContentList.astro` currently attach `document` listeners assuming full page reloads. In SvelteKit, always return cleanup functions from `onMount` / `$effect`.
6. **Tools SSR:** Export `export const ssr = false;` in `src/routes/tools/+layout.ts` — the exact equivalent of `client:only="svelte"` for Bits UI, WebGPU, Workers, and `localStorage`.
7. **SvelteKit 3 toolchain details** (from your `svelte-kit.md` notes):
   - No `svelte.config.js` — config lives inside `sveltekit({ ... })` in `vite.config.ts`.
   - Subpath `#lib/*` imports in `package.json#imports` (with extensions) instead of `$lib`.
   - `import { env } from 'cloudflare:workers'` (not `event.platform.env`).
   - Check if `bits-ui` still needs `"overrides": { "runed": "^0.38.0" }` under npm on Kit 3.

---

## 3. Target Architecture & Key Code Patterns

### A. `vite.config.ts` + `wrangler.jsonc` (Hybrid Prerender + Workers)

Use **`@sveltejs/adapter-cloudflare`** (not the deprecated `@sveltejs/adapter-cloudflare-workers`). It deploys directly to **Cloudflare Workers with Static Assets** — handling the Worker bundle (`_worker.js`), static asset routing, and local emulation via Wrangler. Follow the [Cloudflare Workers SvelteKit guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/sveltekit/) and [SvelteKit `adapter-cloudflare` docs](https://svelte.dev/docs/kit/adapter-cloudflare).

Blog posts, tags, feeds, and `.md` twins prerender to static CDN files ($0 Worker cost); `/api/*` and future Remote Functions run on Cloudflare Workers.

```ts
// vite.config.ts (SvelteKit 3 — no svelte.config.js)
import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      adapter: adapter(),
      trailingSlash: 'never',
      compilerOptions: { experimental: { async: true } },
      experimental: { remoteFunctions: true },
    }),
  ],
});
```

```jsonc
// wrangler.jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "khalido-org",
  "main": ".svelte-kit/cloudflare/_worker.js",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": {
    "directory": ".svelte-kit/cloudflare",
    "binding": "ASSETS",
    "html_handling": "drop-trailing-slash",
    "not_found_handling": "404-page"
  },
  "routes": [{ "pattern": "khalido.org", "custom_domain": true }],
  "observability": { "enabled": true }
}
```

Route layout split:
```text
src/routes/
├── +layout.svelte                 # Base shell (header, breadcrumbs, footer, optional fullWidth)
├── +page.svelte / +page.server.ts # Unified feed + kind filters + search (prerender = true)
├── blog/
│   ├── +layout.ts                 # export const prerender = true;
│   ├── [...slug]/+page.svelte     # Handles both category pages & posts
│   └── [...id].md/+server.ts      # Prerendered markdown twins (with entries())
├── data/oil/+page.svelte          # Native Svelte data story + colocated OilPriceChart.svelte
├── tags/[tag]/+page.svelte        # Tag research notebook + multi-tag intersection
├── tools/
│   ├── +layout.ts                 # export const prerender = true; export const ssr = false;
│   ├── models/+page.svelte        # All 10+ tools as plain SvelteKit routes
│   ├── transcribe/+page.svelte
│   ├── sydney-clock/+page.svelte
│   └── csv/+page.svelte           # Future DuckDB-WASM profiler
├── api/                           # Dynamic Cloudflare Worker routes (prerender = false)
│   └── ...                        # Optional BYOK/owner-gated proxies, auth, remote fns
├── llms.txt/+server.ts            # Prerendered agent index
├── rss.xml/+server.ts             # Prerendered feed (+ optional /rss-posts.xml)
└── search-index.json/+server.ts   # Prerendered full-text index (posts + asides + tools)
```

---

### B. Reusing Standalone `satteri` + Build-Time Shiki (Zero Client JS for Posts)

Your existing `softBreaks` and `aiDirective` (`:::ai`) plugins move straight out of `astro.config.mjs` into `#lib/server/markdown.ts`, paired with `shiki` at prerender time:

```ts
// src/lib/server/markdown.ts (runs only in Node during build/prerender)
import { defineMdastPlugin, renderMarkdown } from 'satteri'; // verify exact export on migration
import { getSingletonHighlighter } from 'shiki';

const softBreaks = defineMdastPlugin({
  name: 'soft-breaks',
  text(node, ctx) {
    if (!node.value.includes('\n')) return;
    const out = [];
    node.value.split('\n').forEach((part, i) => {
      if (i > 0) out.push({ type: 'break' });
      if (part) out.push({ type: 'text', value: part });
    });
    ctx.insertAfter(node, out);
    ctx.removeNode(node);
  },
});

const aiDirective = defineMdastPlugin({
  name: 'ai-directive',
  containerDirective(node, ctx) {
    if (node.name !== 'ai') return;
    ctx.setProperty(node, 'data', { hName: 'div', hProperties: { className: 'ai-block' } });
  },
  textDirective(node, ctx) {
    const inner = ctx.textContent(node);
    ctx.replaceNode(node, { type: 'text', value: `:${node.name}${inner ? `[${inner}]` : ''}` });
  },
  leafDirective(node, ctx) {
    const inner = ctx.textContent(node);
    ctx.replaceNode(node, { type: 'text', value: `::${node.name}${inner ? `[${inner}]` : ''}` });
  },
});

// Pair with Shiki getSingletonHighlighter (langAlias: { ai: 'plaintext', gitignore: 'plaintext' })
// and extract headings ({ depth, slug, text }[]) for TOC.svelte during the same pass.
```

Prerendered `.md` twins need an explicit `entries()` generator since SvelteKit's crawler won't guess catch-all `.md` routes:

```ts
// src/routes/blog/[...id].md/+server.ts
import { getAllPosts, formatMarkdownTwin } from '#lib/server/content.js';

export const prerender = true;

export function entries() {
  return getAllPosts({ includeDrafts: true }).map((p) => ({ id: p.id }));
}

export function GET({ params }) {
  const post = getAllPosts({ includeDrafts: true }).find((p) => p.id === params.id);
  if (!post) return new Response('Not found', { status: 404 });
  return new Response(formatMarkdownTwin(post), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
```

---

### C. Simon Willison–Style Asides, Quotes, Links & Tag Graph

Simon's `simonwillison.net` feels effortless to write for because **every short item shares the same chronological stream and tag namespace as full essays**, with zero headline tax and zero click-through tax (short items render *in full* in the feed and on tag pages).

`khalido.org` is already halfway there (`title` is optional, `link`/`via`/`viaTitle`/`bookAuthor`/`rating` are already in the Zod schema, and `/tags/[tag]` already has multi-tag co-occurrence filtering). What makes it click:

```ts
// Unified content schema (Zod) — infers `kind` so frontmatter stays minimal
export const contentSchema = z.object({
  title: z.string().optional(),
  date: z.coerce.date(),
  updated: z.coerce.date().optional(),
  tags: z.array(z.string()).default(['untagged']),
  draft: z.boolean().default(false),
  summary: z.string().optional(),
  // Optional explicit kind; otherwise inferred from fields/folder
  kind: z.enum(['post', 'link', 'quote', 'note', 'til']).optional(),
  // Link / Blogmark
  link: z.string().url().optional(),
  via: z.string().url().optional(),
  viaTitle: z.string().optional(),
  // Quotation (Simon-style extract + brief observation)
  quoteSource: z.string().optional(),
  quoteSourceUrl: z.string().url().optional(),
  quoteContext: z.string().optional(),
  // Book notes (already in your schema, just not rendered yet!)
  bookAuthor: z.string().optional(),
  rating: z.number().min(0).max(5).multipleOf(0.5).optional(),
});

export function resolveKind(id: string, data: z.infer<typeof contentSchema>) {
  if (data.kind) return data.kind;
  if (data.quoteSource) return 'quote';
  if (data.link) return 'link';
  if (id.startsWith('til/')) return 'til';
  if (!data.title) return 'note';
  return 'post';
}
```

**High-impact content-model upgrades:**
- **Render short kinds (`link`, `quote`, `note`) in full** in the homepage stream and on `/tags/[tag]` using the same Sätteri pipeline (fixes the current `getPreview()` bug where short items truncate at 2 paragraphs and leak/drop `:::ai` blocks).
- **Render dormant metadata:** wire up `via` / `viaTitle` on links and `bookAuthor` / `rating` on `/blog/books`.
- **Distinct shapes, minimal chrome:**
  - *Post / Data / TIL:* Title link + concise excerpt.
  - *Link:* External link (`↗` + domain) + full inline commentary + `(via ...)` + `#` permalink.
  - *Quote:* Blockquote first, `— Source` (linked) + brief observation + `#` permalink.
  - *Note:* Direct 1–3 sentence observation + tags + `#` permalink.
- **Unify tools into the tag & search graph:** Keep one typed `src/lib/tools.ts` manifest (`slug`, `name`, `desc`, `date`, `tags`, `runtime: 'local' | 'byok' | 'worker'`) so tools appear on `/tags/ai`, `/tags/sydney`, and in global search.
- **Homepage layout:** Main stream with lightweight kind filter pills (`all | posts | links | quotes | notes | tools`), plus a compact **"Recent Essays & Tools"** highlight column beside/above the tag cloud so long posts never get buried under frequent asides.

---

### D. Interactive Content Enhancements (Zero Markdown Rewrites)

Because `/blog/[...id].md` serves raw markdown to agents, interactive features should **enhance the rendered page** rather than polluting `.md` source files with JSX syntax.

#### 1. Recipe Multiplier Slider (`src/lib/components/RecipeControls.svelte`)
Auditing your 20 recipes in `src/content/blog/recipes/`: they consistently separate `## Ingredients` / `### Spices` / `### Sauce` from `## Steps` / `## Directions`, and use real-world quantities like `1 1/4 tsp`, `350-500 gms`, `~4 tsp`, `400g`, `1.5 lemon juice`.

- Mount `<RecipeControls />` automatically in `BlogPost.svelte` whenever `post.tags.includes('recipes')` or `post.id.startsWith('recipes/')`.
- On mount, walk only `<li>` text nodes between ingredient headings and the `## Steps` / `## Directions` stop heading, skipping times/temps (`min`, `sec`, `hr`, `°`, `c`, `f`).
- Format scaled values cleanly: culinary fractions (`¼, ⅓, ½, ⅔, ¾`) below 10, nearest 5g above 50g, with a soft amber tint whenever `scale !== 1`.
- Bundle two free kitchen superpowers in the same bar: **preset chips (`½× | ¾× | 1× | 1.5× | 2× | 3×`) + fine slider**, **Keep screen awake** (`navigator.wakeLock`), and **tap-to-cross-off** ingredients (saved in `sessionStorage`).

```ts
// Section-scoped quantity matcher (skips times/temps; handles mixed fractions & ranges)
const QTY_RE =
  /(~?)(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?))?(?!\s*(?:min|mins|minutes|sec|seconds|hr|hrs|hours|°|c\b|f\b))/gi;

const FRACS: [number, string][] = [
  [0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'],
];

export function formatCulinary(n: number): string {
  if (n >= 50) return String(Math.round(n / 5) * 5);
  const whole = Math.floor(n);
  const rem = n - whole;
  for (const [val, glyph] of FRACS) {
    if (Math.abs(rem - val) < 0.06) return whole ? `${whole}${glyph}` : glyph;
  }
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}
```

#### 2. Smart Search (BM25 + Optional Decision-Model / Semantic Layer)
- **Layer 1 (0 ms, always on):** Prerender `/search-index.json` (~40 KB gzipped) indexing `blog`, `asides`, `data`, and `tools`. Weighted client-side BM25 (`title 3× > tags 2.5× > summary/quoteSource 2× > full body 1×`) with faceted filters (`kind`, `tags`, `year`) inside a `⌘K` / `/` Bits UI `Command` palette.
- **Layer 2 (optional, on Workers):** A tiny decision-model router (using your Jev / `experimental_decide` pattern or a fast Workers route) to classify natural-language queries:
  - *Exact lookup* → jump straight to top BM25 hit (e.g. `"keema"` → `/blog/recipes/aloo-keema`)
  - *Tool intent* → surface matching tool (e.g. `"transcribe audio"`, `"sydney dst"`, `"deepseek price"`)
  - *Synthesis / "didn't I write about…?"* → pass top-5 BM25 snippets to a fast LLM and stream an answer with clickable links to your own posts.

#### 3. Lightweight Auth on Workers (Without Overdoing It)
Don't install a database just to gate 1–2 personal tools:
- **Level 0 (today):** Client-side BYOK (`keystore.ts`) for public tools.
- **Level 1 (single-owner tools):** **Cloudflare Access (Zero Trust)** — free up to 50 users, zero auth code, protects `/admin/*` or `/api/private/*` at the edge. Or a 30-line `crypto.subtle` HMAC cookie + `wrangler secret put ADMIN_SECRET` in `hooks.server.ts`.
- **Level 2 (if you later want family/public tiers):** Stateless **Better Auth** + Google OAuth (no D1/KV needed, already sketched in `docs/cloudflare.md`).

---

## 4. Phased Migration Plan

1. **Phase 0 — Commit current Astro/Tools milestone** (keep `khalido.org` clean on a known-good commit/tag before touching the framework).
2. **Phase 1 — 1:1 SvelteKit 3 + Cloudflare Workers port (no new features yet):**
   - Scaffold SvelteKit 3 + `@sveltejs/adapter-cloudflare` + Tailwind v4 on a `sveltekit-3` branch.
   - Build `#lib/server/markdown.ts` (`satteri` + `shiki` + `softBreaks` + `aiDirective` + heading extraction) and `#lib/server/content.ts`.
   - Port the 2 layouts, 7 `.astro` components, 3 interactive posts, 10 tools (`ssr = false`), `/llms.txt`, `/blog/[...id].md`, `/rss.xml`, `/sitemap.xml`.
   - Verify every route, URL parity, and `dist`/Workers build in `agent-browser`, then cut over `khalido.org` DNS in `wrangler.jsonc`.
3. **Phase 2 — Content model & writing velocity:**
   - First-class `kind` (`post | link | quote | note | til`), full inline rendering for short items, `via` + book `rating` rendering, tools in tags/search, Obsidian Clipper templates for `Quote` & `Note`.
4. **Phase 3 — Interactive & Workers playground:**
   - Recipe multiplier slider + cook-mode wake lock on `/blog/recipes/*`.
   - `/tools/csv` with DuckDB-WASM 1.4 (`SUMMARIZE` + SQL + LayerChart 2.16).
   - Smart `⌘K` search + optional Workers API routes / Remote Functions + lightweight owner auth.

---

## 5. Deployment: Cloudflare Workers Builds vs. GitHub Actions

Both deploy the same `wrangler.jsonc` bundle directly to Cloudflare Workers:

| Option | Pros | Trade-offs |
| :--- | :--- | :--- |
| **Cloudflare Workers Builds** *(recommended)* | Zero CI YAML, no `CLOUDFLARE_API_TOKEN` secret to rotate in GitHub, **automatic PR preview URLs** + GitHub check runs (ideal for previewing the `sveltekit-3` branch before DNS cutover), 6,000 build min/mo already included on your $5/mo Paid Workers plan | Build config lives in the Cloudflare dashboard rather than `.github/workflows/`; less suited for custom multi-step CI gates |
| **GitHub Actions** (`cloudflare/wrangler-action@v3`) | Everything versioned in `.github/workflows/deploy.yml`, easy to gate deploys on `svelte-check`/tests, can commit scheduled data refreshes (`fetch-market.ts`, `fetch-oil-news.ts`) back to git | Needs `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` secrets; no automatic PR preview URLs out of the box |

**Recommendation:** Use **Cloudflare Workers Builds** for deploys + branch previews, and only keep a GitHub Action if/when you want a scheduled cron job that commits refreshed `static/data/*.json` files or runs pre-merge checks.
