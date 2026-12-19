import { getAllEntries, getAllTags, getRenderedNotes } from '#lib/server/content.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = async () => {
	const entries = getAllEntries();
	const renderedNotes = await getRenderedNotes();
	// Only render short recent notes inline on the homepage so long multi-section notes stay scannable
	const inlineNoteHtml = new Map(
		renderedNotes
			.filter((n) => n.date >= '2025-01-01' && n.headings.length === 0 && n.html.length <= 1600)
			.map((n) => [n.slug, n.html])
	);

	const items = [
		...entries.map((e) => ({
			id: `${e.drawer}:${e.slug}`,
			drawer: e.drawer as 'posts' | 'notes' | 'books' | 'recipes' | 'tools',
			kind: e.kind,
			title: e.title,
			hasExplicitTitle: e.hasExplicitTitle,
			url: e.url,
			date: e.date,
			tags: e.tags,
			excerpt: e.excerpt,
			html: e.drawer === 'notes' ? inlineNoteHtml.get(e.slug) : undefined,
			rating: e.rating
		})),
		...PUBLIC_TOOLS.map((t) => ({
			id: `tools:${t.slug}`,
			drawer: 'tools' as const,
			kind: 'tool' as const,
			title: t.name,
			hasExplicitTitle: true,
			url: `/tools/${t.slug}`,
			date: t.date,
			tags: t.tags,
			excerpt: t.desc,
			html: undefined,
			rating: undefined
		}))
	].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

	return {
		items,
		topTags: getAllTags().slice(0, 24)
	};
};
