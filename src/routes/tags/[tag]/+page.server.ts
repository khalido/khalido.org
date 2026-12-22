import { error } from '@sveltejs/kit';
import { getAllEntries, getAllTags } from '#lib/server/content.ts';
import { buildStreamItems } from '#lib/server/stream.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getAllTags().map(({ tag }) => ({ tag }));
};

export const load: PageServerLoad = async ({ params }) => {
	const tag = params.tag;
	const matchingEntries = getAllEntries().filter((e) => e.tags.includes(tag));
	const matchingTools = PUBLIC_TOOLS.filter((t) => t.tags.includes(tag));

	const items = await buildStreamItems({
		entries: matchingEntries,
		tools: matchingTools,
		inlineLimit: 40
	});

	if (items.length === 0) error(404, `No items tagged "${tag}"`);

	const relatedMap = new Map<string, number>();
	for (const item of items) {
		for (const t of item.tags) {
			if (t === tag) continue;
			relatedMap.set(t, (relatedMap.get(t) ?? 0) + 1);
		}
	}
	const relatedTags = [...relatedMap.entries()]
		.map(([name, count]) => ({ name, count }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

	return { tag, items, relatedTags };
};
