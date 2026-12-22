import type { ContentEntry } from './content.ts';
import { renderMarkdown } from './markdown.ts';
import type { ToolManifestEntry } from '#lib/tools.ts';

export interface StreamItem {
	id: string;
	drawer: 'posts' | 'notes' | 'books' | 'recipes' | 'tools';
	kind: string;
	title: string;
	hasExplicitTitle: boolean;
	url: string;
	link?: string;
	linkHost?: string;
	quoteSource?: string;
	date: string;
	tags: string[];
	excerpt: string;
	html?: string;
	rating?: number;
}

function stripAiBlocksFromHtml(html: string): string {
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

export async function buildStreamItems(options: {
	entries: ContentEntry[];
	tools?: ToolManifestEntry[];
	inlineLimit?: number;
}): Promise<StreamItem[]> {
	const { entries, tools = [], inlineLimit = 18 } = options;

	const rawById = new Map<string, ContentEntry>();
	const items: StreamItem[] = [
		...entries.map((e) => {
			const id = `${e.drawer}:${e.slug}`;
			rawById.set(id, e);
			return {
				id,
				drawer: e.drawer,
				kind: e.kind,
				title: e.title,
				hasExplicitTitle: e.hasExplicitTitle,
				url: e.url,
				link: e.link,
				linkHost: linkHostname(e.link),
				quoteSource: e.quoteSource,
				date: e.date,
				tags: e.tags,
				excerpt: e.excerpt,
				rating: e.rating
			};
		}),
		...tools.map((t) => ({
			id: `tools:${t.slug}`,
			drawer: 'tools' as const,
			kind: 'tool',
			title: t.name,
			hasExplicitTitle: true,
			url: `/tools/${t.slug}`,
			date: t.date,
			tags: t.tags,
			excerpt: t.desc
		}))
	].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

	// Render inline HTML ONLY for short notes inside the visible rich window so unused HTML never bloats payloads
	const topWindow = items.slice(0, inlineLimit);
	await Promise.all(
		topWindow.map(async (item) => {
			if (item.drawer !== 'notes') return;
			const entry = rawById.get(item.id);
			if (!entry || !entry.bodyMarkdown) return;
			const rendered = await renderMarkdown(entry.bodyMarkdown);
			if (rendered.headings.length > 0) return;
			const clean = stripAiBlocksFromHtml(rendered.html);
			if (clean.length > 0 && clean.length <= 1600) {
				item.html = clean;
			}
		})
	);

	return items;
}
