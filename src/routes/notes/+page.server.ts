import { getDrawerEntries } from '#lib/server/content.ts';
import { buildStreamItems } from '#lib/server/stream.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = async () => {
	const entries = getDrawerEntries('notes');
	const items = await buildStreamItems({
		entries,
		inlineLimit: entries.length,
		includeAiBlocks: true,
		renderAllInline: true
	});
	return { items };
};
