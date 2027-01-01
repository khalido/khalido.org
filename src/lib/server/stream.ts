import type { ContentEntry } from './content.ts';
import { renderMarkdown } from './markdown.ts';
import type { ToolManifestEntry } from '#lib/tools.ts';

export const HOME_PAGE_SIZE = 25;

export interface StreamItem {
	id: string;
	drawer: 'posts' | 'notes' | 'books' | 'recipes' | 'tools';
	kind: string;
	title: string;
	hasExplicitTitle: boolean;
	url: string;
	link?: string;
	linkHost?: string;
	linkInBody?: boolean;
	quoteSource?: string;
	date: string;
	updated?: string;
	tags: string[];
	excerpt: string;
	html?: string;
	bookAuthor?: string;
	rating?: number;
}

export interface StreamPagination {
	page: number;
	totalPages: number;
	totalItems: number;
	pageSize: number;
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
	offset?: number;
	limit?: number;
	inlineLimit?: number;
	maxInlineChars?: number;
	includeAiBlocks?: boolean;
	renderAllInline?: boolean;
}): Promise<StreamItem[]> {
	const {
		entries,
		tools = [],
		offset = 0,
		limit,
		inlineLimit,
		maxInlineChars = 950,
		includeAiBlocks = false,
		renderAllInline = false
	} = options;

	const rawById = new Map<string, ContentEntry>();
	const allItems: StreamItem[] = [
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
				updated: e.updated,
				tags: e.tags,
				excerpt: e.excerpt,
				bookAuthor: e.bookAuthor,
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
			updated: t.updated,
			tags: t.tags,
			excerpt: t.desc
		}))
	].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

	const items = limit !== undefined ? allItems.slice(offset, offset + limit) : allItems.slice(offset);
	const renderCap = inlineLimit ?? items.length;

	// Render inline HTML ONLY for short notes inside the visible slice so asides stay compact
	// and never tower over full posts on the homepage.
	const topWindow = items.slice(0, renderCap);
	await Promise.all(
		topWindow.map(async (item) => {
			if (item.drawer !== 'notes') return;
			const entry = rawById.get(item.id);
			if (!entry || !entry.bodyMarkdown) return;
			const rendered = await renderMarkdown(entry.bodyMarkdown);
			if (!renderAllInline && rendered.headings.length > 0) return;
			const clean = includeAiBlocks ? rendered.html.trim() : stripAiBlocksFromHtml(rendered.html);
			const hasCodeBlock = clean.includes('<pre');
			if (clean.length > 0 && (renderAllInline || (clean.length <= maxInlineChars && !hasCodeBlock))) {
				item.html = clean;
				if (item.link) {
					const host = item.linkHost ?? '';
					item.linkInBody =
						clean.includes(item.link) ||
						(host.length > 0 && new RegExp(`<a\\s[^>]*href="https?:\\/\\/(?:www\\.)?${host.replace(/\./g, '\\.')}`, 'i').test(clean));
				}
			}
		})
	);

	return items;
}

export async function buildPaginatedHomeStream(options: {
	entries: ContentEntry[];
	tools: ToolManifestEntry[];
	page: number;
	pageSize?: number;
}): Promise<{ items: StreamItem[]; pagination: StreamPagination } | null> {
	const { entries, tools, page, pageSize = HOME_PAGE_SIZE } = options;
	const totalItems = entries.length + tools.length;
	const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
	if (!Number.isInteger(page) || page < 1 || page > totalPages) return null;

	const offset = (page - 1) * pageSize;
	const items = await buildStreamItems({
		entries,
		tools,
		offset,
		limit: pageSize,
		inlineLimit: pageSize,
		maxInlineChars: 950
	});

	return {
		items,
		pagination: { page, totalPages, totalItems, pageSize }
	};
}
