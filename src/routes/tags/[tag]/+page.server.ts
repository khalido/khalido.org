import { error } from '@sveltejs/kit';
import { getAllEntries } from '#lib/server/content.ts';
import { TOOLS } from '#lib/tools.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

function collectAllTagNames(): string[] {
	const set = new Set<string>();
	for (const e of getAllEntries()) {
		for (const t of e.tags) set.add(t);
	}
	for (const tool of TOOLS) {
		for (const t of tool.tags) set.add(t);
	}
	return [...set];
}

export const entries: EntryGenerator = () => {
	return collectAllTagNames().map((tag) => ({ tag }));
};

export const load: PageServerLoad = ({ params }) => {
	const tag = params.tag;
	const matchingEntries = getAllEntries()
		.filter((e) => e.tags.includes(tag))
		.map((e) => ({
			id: `${e.drawer}:${e.slug}`,
			drawer: e.drawer as 'posts' | 'notes' | 'books' | 'recipes' | 'tools',
			title: e.title,
			url: e.url,
			date: e.date,
			excerpt: e.excerpt,
			tags: e.tags
		}));

	const matchingTools = TOOLS.filter((t) => t.tags.includes(tag)).map((t) => ({
		id: `tools:${t.slug}`,
		drawer: 'tools' as const,
		title: t.name,
		url: `/tools/${t.slug}`,
		date: t.date,
		excerpt: t.desc,
		tags: t.tags
	}));

	const items = [...matchingEntries, ...matchingTools].sort((a, b) =>
		b.date.localeCompare(a.date)
	);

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
