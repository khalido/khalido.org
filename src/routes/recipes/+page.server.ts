import { getDrawerEntries } from '#lib/server/content.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = () => {
	const recipes = getDrawerEntries('recipes').map((r) => ({
		slug: r.slug,
		title: r.title,
		date: r.date,
		url: r.url,
		excerpt: r.excerpt,
		tags: r.tags.filter((t) => t !== 'recipes')
	}));
	return { recipes };
};
