import { getAllEntries, getAllTags } from '#lib/server/content.ts';
import { buildStreamItems } from '#lib/server/stream.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = async () => {
	const items = await buildStreamItems({
		entries: getAllEntries(),
		tools: PUBLIC_TOOLS,
		inlineLimit: 18
	});

	return {
		items,
		topTags: getAllTags().slice(0, 24)
	};
};
