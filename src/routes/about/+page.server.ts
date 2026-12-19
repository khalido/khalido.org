import aboutMd from '../../../content/about.md?raw';
import { renderMarkdown } from '#lib/server/markdown.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = async () => {
	const { html } = await renderMarkdown(aboutMd);
	return { html };
};
