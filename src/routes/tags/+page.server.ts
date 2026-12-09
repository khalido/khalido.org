import { getAllEntries } from '#lib/server/content.ts';
import { TOOLS } from '#lib/tools.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = () => {
	const counts = new Map<string, number>();
	for (const entry of getAllEntries()) {
		for (const tag of entry.tags) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}
	for (const tool of TOOLS) {
		for (const tag of tool.tags) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}

	const tags = [...counts.entries()]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

	return { tags };
};
