---
name: verify
description: Verify khalido.org changes end-to-end — typecheck, production build, zero draft leaks in feeds/chunks, Cloudflare Worker size check, and live headless browser verification on affected routes. Run before committing non-trivial work or deploying.
user-invocable: true
---

# /verify

Closed-loop verification for **khalido.org**. Do not declare a change done from code inspection alone — run the build, check invariants, and click through affected pages in a real browser.

## 1. Typecheck & production build

```bash
npm run check && npm run build
```

Must exit `0` with zero TypeScript/Svelte errors. For any edited `.svelte` file, also run `svelte-autofixer` beforehand.

## 2. Draft-leak & public feed invariants

Verify zero `draft: true` slugs appear in prerendered feeds or production JS chunks:

```bash
python3 - <<'PY'
import glob, json, os, re
from pathlib import Path

out = Path('.cloudflare/output/v1/workers/default/assets')
assert out.exists(), "Build output missing — run npm run build first"

# Collect all draft slugs from content/
draft_slugs = set()
for p in glob.glob('content/**/*.md', recursive=True):
    txt = Path(p).read_text(encoding='utf-8')
    if re.search(r'^draft:\s*true\b', txt, re.M):
        rel = p.replace('\\', '/')
        if rel.endswith('/index.md'):
            slug = rel.split('/')[-2]
        else:
            slug = re.sub(r'^\d{4}-\d{2}-\d{2}-', '', Path(rel).stem)
        draft_slugs.add(slug)

# 1. JSON feeds parse cleanly and contain zero draft slugs
for name in ('feed.json', 'search-index.json'):
    raw = (out / name).read_text(encoding='utf-8')
    data = json.loads(raw)
    leaks = [s for s in draft_slugs if f'/{s}' in raw]
    assert not leaks, f"Draft slug leaked into {name}: {leaks}"
    count = len(data['items']) if 'items' in data else len(data['docs'])
    print(f"OK {name}: {count} entries, {len(raw)/1024:.1f} KB, 0 draft leaks")

# 2. Text feeds contain zero draft slugs
for name in ('llms.txt', 'rss.xml'):
    raw = (out / name).read_text(encoding='utf-8')
    leaks = [s for s in draft_slugs if f'/{s}' in raw]
    assert not leaks, f"Draft slug leaked into {name}: {leaks}"
    print(f"OK {name}: {len(raw)/1024:.1f} KB, 0 draft leaks")

# 3. No draft post folders leaked into immutable client chunks
chunks = list((out / '_app/immutable/chunks').glob('*.js'))
draft_post_dirs = [
    Path(p).parent.name
    for p in glob.glob('content/posts/*/index.md')
    if re.search(r'^draft:\s*true\b', Path(p).read_text(encoding='utf-8'), re.M)
]
for d in draft_post_dirs:
    for c in chunks:
        if d in c.name:
            raise AssertionError(f"Draft post folder {d} leaked into prod chunk {c.name}")
print(f"OK prod chunks ({len(chunks)} files): 0 draft folder leaks")
PY
```

## 3. Cloudflare Worker bundle size check

Confirm the Worker server bundle stays well under Cloudflare's 3 MiB compressed free ceiling:

```bash
gzip -c .cloudflare/output/v1/workers/default/bundle/index.js 2>/dev/null | wc -c && du -sh .cloudflare/output/v1/workers/default/bundle/
```

Flag if the total gzipped Worker upload approaches `2.8 MiB` (historically ~2.55 MiB due to Shiki grammars).

## 4. Real-browser check (`agent-browser`)

For any UI, CSS, route, embed, or tool change:
1. Preview locally (`npm run preview`, port `4173`) — or check the live `workers.dev` preview URL after deploying. (Use `npm run dev` when testing `draft: true` pages.)
2. Open `/` and every affected route in `agent-browser` at `1440x900` (and `390x844` if layout changed).
3. Click interactive controls (tabs, search modal `⌘K`, tool actions, lazy embeds) — don't stop at initial render.
4. Run `agent-browser errors` (must be empty), take & inspect a screenshot when visuals changed, and run `agent-browser close`.

## Output

Report a crisp 4-line receipt:
- `check & build`: pass/fail
- `feeds & drafts`: item counts + `0 leaks`
- `worker size`: bundle size
- `browser`: routes checked + console errors (`0`)
