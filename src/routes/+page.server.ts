import { getAllEntries, getAllTags, getRenderedNotes } from '#lib/server/content.ts';
import { TOOLS } from '#lib/tools.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = async () => {
	const entries = getAllEntries();
	const renderedNotes = await getRenderedNotes();
	const noteHtmlBySlug = new Map(renderedNotes.map((n) => [n.slug, n.html]));

	const items = [
		...entries.map((e) => ({
			id: `${e.drawer}:${e.slug}`,
			drawer: e.drawer as 'posts' | 'notes' | 'books' | 'recipes' | 'tools',
			kind: e.kind,
			title: e.title,
			hasExplicitTitle: e.hasExplicitTitle,
			url: e.url,
			link: e.link,
			via: e.via,
			viaTitle: e.viaTitle,
			date: e.date,
			tags: e.tags,
			excerpt: e.excerpt,
			html: e.drawer === 'notes' ? noteHtmlBySlug.get(e.slug) : undefined,
			bookAuthor: e.bookAuthor,
			rating: e.rating
		})),
		...TOOLS.filter((t) => !t.test).map((t) => ({
			id: `tools:${t.slug}`,
			drawer: 'tools' as const,
			kind: 'tool' as const,
			title: t.name,
			hasExplicitTitle: true,
			url: `/tools/${t.slug}`,
			link: undefined,
			via: undefined,
			viaTitle: undefined,
			date: t.date,
			tags: t.tags,
			excerpt: t.desc,
			html: undefined,
			bookAuthor: undefined,
			rating: undefined
		}))
	].sort((a, b) => b.date.localeCompare(a.date));

	const counts = {
		posts: entries.filter((e) => e.drawer === 'posts').length,
		notes: entries.filter((e) => e.drawer === 'notes').length,
		books: entries.filter((e) => e.drawer === 'books').length,
		recipes: entries.filter((e) => e.drawer === 'recipes').length,
		tools: TOOLS.filter((t) => !t.test).length
	};

	return {
		items,
		counts,
		topTags: getAllTags().slice(0, 24)
	};
};
