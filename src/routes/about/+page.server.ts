import { renderMarkdown } from '#lib/server/markdown.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

const ABOUT_MD = `# About

This is an old fashioned blog, written by hand.

AI written stuff is put in its own box:

:::ai
This section was written by AI. Well actually it was written by me, but this is how AI written sections will look like.
:::

## Colophon

This website has gone through many iterations - my original blog was html pages on geocities, then movabletype, wordpress, my own python script, then hugo, then back to [an overly complicated python script](https://github.com/khalido/blog/blob/master/bloggy/blog.py), then Astro, and now SvelteKit 3 on Cloudflare Workers.

- [SvelteKit 3](https://svelte.dev/docs/kit) & [Svelte 5](https://svelte.dev/) — site and interactive tools
- [Sätteri](https://satteri.bruits.org/) & [Shiki](https://shiki.style/) — build-time markdown and syntax highlighting
- [Tailwind CSS](https://tailwindcss.com) — styling
- [Cloudflare Workers](https://workers.cloudflare.com/) — hosting and static assets
`;

export const load: PageServerLoad = async () => {
	const { html } = await renderMarkdown(ABOUT_MD);
	return { html };
};
