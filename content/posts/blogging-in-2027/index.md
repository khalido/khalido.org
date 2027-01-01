---
title: "the end of all the blog engines and return of the blogging"
date: 2027-01-01
tags: [blogging, ai, svelte]
draft: true
---

Over the decades, I've spent way more time wiring blog engines - from writing html on geocities to [figuring out css](https://alistapart.com/), later on moving on to [python](https://book.diveintopython.org/toc/index.html). Heck I even did a brief stint in [Astro](https://astro.build/) figuring out [content collections](https://docs.astro.build/en/guides/content-collections/) and [islands](https://docs.astro.build/en/guides/server-islands/).

As you can see on this blog, it has had a lot of code changes and total transformations but very little words.

The advent of LLMS has thankfully cured me of the need to write any more blog engines. In 2027, that is dead. the most important thing really is human understanding - which for some humans comes through from writing. Your own words.

The biggest use case of my blog has been:
1. going to a recipe like [aloo-keema](/recipes/aloo-keema) and making it. 
2. finding something i wrote about something or a useful link. Now this didn't really work out as all my links went to my browser, to pinboard, really anywhere but here. 

TODO: write this — why I dogfooded Svelte here (already using it for work projects) and why complex stacks + interactive charts (instead of exporting static matplotlib PNGs) finally feel lightweight when an agent handles the plumbing.

<BlogArchitecture />

:::ai
How this site moved from Astro to its current setup: content lives as plain Markdown in `content/` (`posts/`, `notes/`, `books/`, `recipes/`) and is loaded at build time by a ~150-line internal `content-kit` library using Vite's `import.meta.glob` and Zod v4 validation (no `node:fs`, full HMR). Markdown compiles through Sätteri and fine-grained Shiki with automatic Paper Mono margin sidenotes, while interactive Svelte 5 widgets (colocated `_Chart.svelte` files, `<CodeRunner />` for inline JS/Observable Plot, `<YouTube />`, `<Tweet />`) lazy-load only on posts that use them. Pushing to GitHub builds static HTML plus Cloudflare Worker routes, along with `.md` twins, `/llms.txt`, `/feed.json`, and a lazy Fuse 7.6 `⌘K` search index. *(Stack as of January 2027.)*
:::

TODO: write this — quick shoutout to 1–2 interactive posts you're excited to actually write now (e.g. [Oil Prices](/data/oil), [Flood Fill](/posts/flood-fill), or [CodeRunner](/posts/coderunner)).
