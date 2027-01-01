import { error, redirect } from '@sveltejs/kit';
import { getAllEntries, getAllTags } from '#lib/server/content.ts';
import { buildPaginatedHomeStream, HOME_PAGE_SIZE } from '#lib/server/stream.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

const DRAWER_MIRROR_TAGS = new Set(['recipes', 'books', 'tools']);

function homeEntries() {
	return getAllEntries().filter((e) => e.drawer !== 'recipes');
}

export const entries: EntryGenerator = () => {
	const totalItems = homeEntries().length + PUBLIC_TOOLS.length;
	const totalPages = Math.max(1, Math.ceil(totalItems / HOME_PAGE_SIZE));
	const pages: Array<{ page: string }> = [];
	for (let p = 2; p <= totalPages; p++) {
		pages.push({ page: String(p) });
	}
	return pages;
};

export const load: PageServerLoad = async ({ params }) => {
	if (!/^\d+$/.test(params.page)) error(404, 'Invalid page number');
	const pageNum = Number(params.page);
	if (pageNum === 1) redirect(301, '/');

	const result = await buildPaginatedHomeStream({
		entries: homeEntries(),
		tools: PUBLIC_TOOLS,
		page: pageNum
	});

	if (!result) error(404, `Page ${pageNum} not found`);

	return {
		items: result.items,
		pagination: result.pagination,
		topTags: getAllTags().filter((t) => !DRAWER_MIRROR_TAGS.has(t.tag))
	};
};
