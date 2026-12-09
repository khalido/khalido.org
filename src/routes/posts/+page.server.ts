import { getDrawerEntries } from '#lib/server/content.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = () => {
	const posts = getDrawerEntries('posts').map((p) => ({
		slug: p.slug,
		title: p.title,
		date: p.date,
		url: p.url,
		tags: p.tags,
		excerpt: p.excerpt
	}));
	return { posts };
};
