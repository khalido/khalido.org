import { getAllEntries, getAllTags, getRenderedNotes } from '#lib/server/content.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

function stripAiBlocksFromHtml(html: string): string {
	// Keep homepage inline notes concise and strictly in KO's voice; full :::ai blocks stay on the note page
	return html.replace(/<div class="ai-block">[\s\S]*?<\/div>/g, '').trim();
}

function linkHostname(url?: string): string | undefined {
	if (!url) return undefined;
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return undefined;
	}
}

export const load: PageServerLoad = async () => {
	const entries = getAllEntries();
	const renderedNotes = await getRenderedNotes();
	// Only render short recent notes inline on the homepage so long multi-section notes stay scannable
	const inlineNoteHtml = new Map(
		renderedNotes
			.filter((n) => n.date >= '2025-01-01' && n.headings.length === 0)
			.map((n) => [n.slug, stripAiBlocksFromHtml(n.html)] as const)
			.filter(([, html]) => html.length > 0 && html.length <= 1600)
	);

	const items = [
		...entries.map((e) => ({
			id: `${e.drawer}:${e.slug}`,
			drawer: e.drawer as 'posts' | 'notes' | 'books' | 'recipes' | 'tools',
			kind: e.kind,
			title: e.title,
			hasExplicitTitle: e.hasExplicitTitle,
			url: e.url,
			link: e.link,
			linkHost: linkHostname(e.link),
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
			link: undefined,
			linkHost: undefined,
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
