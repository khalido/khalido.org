import { error } from '@sveltejs/kit';
import { getDrawerEntries, getRenderedEntry } from '#lib/server/content.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getDrawerEntries('notes').map((e) => ({ slug: e.slug }));
};

export const load: PageServerLoad = async ({ params }) => {
	const note = await getRenderedEntry('notes', params.slug);
	if (!note) error(404, 'Note not found');
	return { note };
};
