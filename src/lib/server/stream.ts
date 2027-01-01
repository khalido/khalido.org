import type { ContentEntry } from './content.ts';
import { renderMarkdown } from './markdown.ts';
import { hostnameLabel } from '#lib/text-utils.ts';
import type { ToolManifestEntry } from '#lib/tools.ts';

export const HOME_PAGE_SIZE = 25;
export const DRAWER_MIRROR_TAGS = new Set(['recipes', 'books', 'tools']);

export function pickSidebarTopics(
	allTags: Array<{ tag: string; count: number }>,
	limit = 12
): { topTags: Array<{ tag: string; count: number }>; totalTagCount: number } {
	const topicTags = allTags.filter((t) => !DRAWER_MIRROR_TAGS.has(t.tag));
	const recurring = topicTags.filter((t) => t.count >= 3);
	const topTags = (recurring.length >= 8 ? recurring : topicTags).slice(0, limit);
	return { topTags, totalTagCount: allTags.length };
}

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
	truncated?: boolean;
	bookAuthor?: string;
	rating?: number;
}

export interface StreamPagination {
	page: number;
	totalPages: number;
	totalItems: number;
	pageSize: number;
}

function stripAiDirectives(markdown: string): string {
	return markdown.replace(/^:::ai[ \t]*\r?\n[\s\S]*?^:::[ \t]*$/gm, '').trim();
}

const MORE_MARKER_RE = /<!--\s*more\s*-->/i;

/**
 * Extract the first 2–3 top-level readable HTML blocks (paragraphs, blockquotes, lists)
 * for longer asides on `/` so they keep real links and quote styling without towering over the feed.
 * Stops before headings or code blocks.
 */
function extractPreviewBlocks(html: string, maxBlocks = 3, maxChars = 760): string | null {
	const blockRe =
		/<(p|blockquote|ul|ol|h[1-6]|pre|div|hr|table)(?:\s[^>]*)?>[\s\S]*?<\/\1>|<hr\s*\/?>/gi;
	const chosen: string[] = [];
	let totalLen = 0;

	for (const match of html.matchAll(blockRe)) {
		const tag = (match[1] ?? 'hr').toLowerCase();
		const block = match[0];
		// Stop before section headings, code blocks, or tables
		if (tag.startsWith('h') || tag === 'pre' || tag === 'table') break;
		if (tag === 'p' || tag === 'blockquote' || tag === 'ul' || tag === 'ol') {
			const plainLen = block.replace(/<[^>]+>/g, '').length;
			if (chosen.length > 0 && (chosen.length >= maxBlocks || totalLen + plainLen > maxChars)) {
				break;
			}
			chosen.push(block);
			totalLen += plainLen;
		}
	}

	return chosen.length > 0 ? chosen.join('\n') : null;
}

function linkHostname(url?: string): string | undefined {
	if (!url) return undefined;
	const host = hostnameLabel(url);
	return host === url ? undefined : host;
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
			const rawSource = includeAiBlocks
				? entry.bodyMarkdown
				: stripAiDirectives(entry.bodyMarkdown);
			if (!rawSource) return;

			const hasMoreMarker = !renderAllInline && MORE_MARKER_RE.test(rawSource);
			const sourceMarkdown = hasMoreMarker
				? rawSource.split(MORE_MARKER_RE)[0].trim()
				: rawSource;
			if (!sourceMarkdown) return;

			const rendered = await renderMarkdown(sourceMarkdown);
			const clean = rendered.html.trim();
			if (!clean) return;
			const hasEmbeds = rendered.segments.some((s) => s.type === 'embed');

			const fitsWhole =
				renderAllInline ||
				(!hasMoreMarker &&
					!hasEmbeds &&
					rendered.headings.length === 0 &&
					clean.length <= maxInlineChars &&
					!clean.includes('<pre'));

			if (fitsWhole) {
				item.html = clean;
				item.truncated = false;
			} else if (hasMoreMarker) {
				item.html = clean;
				item.truncated = true;
			} else {
				const preview = extractPreviewBlocks(clean);
				if (preview) {
					item.html = preview;
					item.truncated = hasEmbeds || preview.length < clean.length;
				}
			}

			if (item.html && item.link) {
				const host = item.linkHost ?? '';
				item.linkInBody =
					item.html.includes(item.link) ||
					(host.length > 0 &&
						new RegExp(
							`<a\\s[^>]*href="https?:\\/\\/(?:www\\.)?${host.replace(/\./g, '\\.')}`,
							'i'
						).test(item.html));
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
