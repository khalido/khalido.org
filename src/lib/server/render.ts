import { getDrawerEntries, type ContentEntry, type Drawer } from './content.ts';
import { renderMarkdown, type Heading, type MarkdownSegment } from './markdown.ts';

export interface RenderedContent extends Omit<ContentEntry, 'rawMarkdown' | 'bodyMarkdown'> {
	html: string;
	headings: Heading[];
	segments: MarkdownSegment[];
}

function stripRawMarkdown(entry: ContentEntry): Omit<ContentEntry, 'rawMarkdown' | 'bodyMarkdown'> {
	const { rawMarkdown: _raw, bodyMarkdown: _body, ...rest } = entry;
	return rest;
}

/**
 * Prerender-only entry renderer (imports Sätteri + Shiki via `./markdown.ts`).
 * Kept separate from `./content.ts` so metadata/collection lookups never pull Shiki or
 * Sätteri's native NAPI binary into dynamic Cloudflare Worker bundles.
 */
export async function getRenderedEntry(
	drawer: Drawer,
	slug: string,
	opts?: { includeDrafts?: boolean; includeUnlisted?: boolean }
): Promise<RenderedContent | null> {
	const entry = getDrawerEntries(drawer, {
		includeDrafts: opts?.includeDrafts,
		includeUnlisted: opts?.includeUnlisted ?? true
	}).find((e) => e.slug === slug && !e.isInteractiveRoute);
	if (!entry) return null;
	const { html, headings, segments } = await renderMarkdown(entry.bodyMarkdown);
	const hasEmbeds = segments.some((s) => s.type === 'embed');
	return {
		...stripRawMarkdown(entry),
		html: hasEmbeds ? '' : html,
		headings,
		segments: hasEmbeds ? segments : []
	};
}
