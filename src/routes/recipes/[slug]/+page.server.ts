import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { getDrawerEntries, getRenderedEntry } from '#lib/server/content.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getDrawerEntries('recipes', { includeUnlisted: true }).map((e) => ({ slug: e.slug }));
};

export const load: PageServerLoad = async ({ params }) => {
	const recipe = await getRenderedEntry('recipes', params.slug, { includeDrafts: dev });
	if (!recipe) error(404, 'Recipe not found');
	return { recipe };
};
