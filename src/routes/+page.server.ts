import { getAllEntries, getAllTags } from '#lib/server/content.ts';
import {
	buildPaginatedHomeStream,
	HOME_PAGE_SIZE,
	pickSidebarTopics
} from '#lib/server/stream.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = async () => {
	// Keep recipes in their dedicated /recipes section so the main stream stays reading/writing + tools.
	const streamEntries = getAllEntries().filter((e) => e.drawer !== 'recipes');
	const result = await buildPaginatedHomeStream({
		entries: streamEntries,
		tools: PUBLIC_TOOLS,
		page: 1
	});
	const { topTags, totalTagCount } = pickSidebarTopics(getAllTags());

	return {
		items: result?.items ?? [],
		pagination: result?.pagination ?? {
			page: 1,
			totalPages: 1,
			totalItems: 0,
			pageSize: HOME_PAGE_SIZE
		},
		topTags,
		totalTagCount
	};
};
