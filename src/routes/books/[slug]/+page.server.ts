import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { getDrawerEntries } from '#lib/server/content.ts';
import { getRenderedEntry } from '#lib/server/render.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getDrawerEntries('books', { includeUnlisted: true }).map((e) => ({ slug: e.slug }));
};

export const load: PageServerLoad = async ({ params }) => {
	const book = await getRenderedEntry('books', params.slug, { includeDrafts: dev });
	if (!book) error(404, 'Book note not found');
	return { book };
};
