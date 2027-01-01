import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { getDrawerEntries } from '#lib/server/content.ts';
import { parseRecipe } from '#lib/server/recipe.ts';
import { getRenderedEntry } from '#lib/server/render.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getDrawerEntries('recipes', { includeUnlisted: true }).map((e) => ({ slug: e.slug }));
};

export const load: PageServerLoad = async ({ params }) => {
	const recipe = await getRenderedEntry('recipes', params.slug, { includeDrafts: dev });
	if (!recipe) error(404, 'Recipe not found');
	const parsed = parseRecipe(recipe);
	return { recipe, parsed };
};
