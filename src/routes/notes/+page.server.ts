import { getRenderedNotes } from '#lib/server/content.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = async () => {
	const notes = await getRenderedNotes();
	return { notes };
};
