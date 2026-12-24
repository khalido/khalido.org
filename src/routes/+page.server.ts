import { getAllEntries, getAllTags } from '#lib/server/content.ts';
import { buildPaginatedHomeStream } from '#lib/server/stream.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = async () => {
	const result = await buildPaginatedHomeStream({
		entries: getAllEntries(),
		tools: PUBLIC_TOOLS,
		page: 1
	});

	return {
		items: result?.items ?? [],
		pagination: result?.pagination ?? { page: 1, totalPages: 1, totalItems: 0, pageSize: 25 },
		topTags: getAllTags().slice(0, 24)
	};
};
