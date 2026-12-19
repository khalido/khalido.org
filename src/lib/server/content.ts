import {
	booksCollection,
	notesCollection,
	postsCollection,
	recipesCollection
} from '#lib/content.config.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import { renderMarkdown, type Heading, type MarkdownSegment } from './markdown.ts';

export type Drawer = 'posts' | 'notes' | 'books' | 'recipes';
export type ContentKind = 'post' | 'link' | 'quote' | 'note' | 'book' | 'recipe' | 'data';

export interface ContentEntry {
	slug: string;
	drawer: Drawer;
	kind: ContentKind;
	url: string;
	mdUrl: string | null;
	sourcePath: string;
	title: string;
	hasExplicitTitle: boolean;
	date: string;
	updated?: string;
	summary?: string;
	note?: string;
	excerpt: string;
	tags: string[];
	draft: boolean;
	unlisted?: boolean;
	readingMinutes: number;
	link?: string;
	via?: string;
	viaTitle?: string;
	quoteSource?: string;
	quoteSourceUrl?: string;
	bookAuthor?: string;
	rating?: number;
	rawMarkdown: string;
	bodyMarkdown: string;
	isInteractiveRoute?: boolean;
}

export interface RenderedContent extends Omit<ContentEntry, 'rawMarkdown' | 'bodyMarkdown'> {
	html: string;
	headings: Heading[];
	segments: MarkdownSegment[];
}

// Interactive SvelteKit routes registered alongside markdown posts so they appear in indexes, tags, RSS, and llms.txt
const INTERACTIVE_ENTRIES: ContentEntry[] = [
	{
		slug: 'coderunner',
		drawer: 'posts',
		kind: 'post',
		url: '/posts/coderunner',
		mdUrl: null,
		sourcePath: 'src/routes/posts/coderunner/+page.svelte',
		title: 'Live code blocks with CodeRunner',
		hasExplicitTitle: true,
		date: '2026-03-09',
		summary: 'Run interactive JavaScript and Observable Plot charts inline in blog posts.',
		excerpt: 'Run interactive JavaScript and Observable Plot charts inline in blog posts.',
		tags: ['javascript', 'dataviz', 'blogging'],
		draft: false,
		readingMinutes: 3,
		rawMarkdown: '',
		bodyMarkdown: '',
		isInteractiveRoute: true
	},
	{
		slug: 'oil-prices',
		drawer: 'posts',
		kind: 'post',
		url: '/data/oil',
		mdUrl: null,
		sourcePath: 'src/routes/data/oil/+page.svelte',
		title: 'Oil Prices',
		hasExplicitTitle: true,
		date: '2026-12-09',
		summary: 'Brent crude oil prices adjusted for inflation since 1987, plus live-refreshable daily prices.',
		excerpt: 'Brent crude oil prices adjusted for inflation since 1987, plus live-refreshable daily prices.',
		tags: ['oil', 'energy', 'data'],
		draft: false,
		readingMinutes: 2,
		rawMarkdown: '',
		bodyMarkdown: '',
		isInteractiveRoute: true
	}
];

function collectAll(includeDrafts: boolean): ContentEntry[] {
	const opts = { includeDrafts };

	const posts: ContentEntry[] = [
		...postsCollection.all(opts).map((doc) => ({
			slug: doc.slug,
			drawer: 'posts' as const,
			kind: 'post' as const,
			url: `/posts/${doc.slug}`,
			mdUrl: `/posts/${doc.slug}.md`,
			sourcePath: doc.sourcePath,
			title: doc.data.title,
			hasExplicitTitle: true,
			date: doc.data.date,
			updated: doc.data.updated,
			summary: doc.data.summary,
			note: doc.data.note,
			excerpt: doc.data.summary ?? doc.excerpt,
			tags: doc.data.tags,
			draft: doc.data.draft,
			unlisted: doc.data.unlisted,
			readingMinutes: doc.readingMinutes,
			rawMarkdown: doc.raw,
			bodyMarkdown: doc.body
		})),
		...INTERACTIVE_ENTRIES
	];

	const notes: ContentEntry[] = notesCollection.all(opts).map((doc) => ({
		slug: doc.slug,
		drawer: 'notes' as const,
		kind: doc.kind,
		url: `/notes/${doc.slug}`,
		mdUrl: `/notes/${doc.slug}.md`,
		sourcePath: doc.sourcePath,
		title: doc.displayTitle,
		hasExplicitTitle: doc.hasExplicitTitle,
		date: doc.data.date,
		updated: doc.data.updated,
		summary: doc.data.summary,
		note: doc.data.note,
		excerpt: doc.data.summary ?? doc.excerpt,
		tags: doc.data.tags,
		draft: doc.data.draft,
		unlisted: doc.data.unlisted,
		readingMinutes: doc.readingMinutes,
		link: doc.data.link,
		via: doc.data.via,
		viaTitle: doc.data.viaTitle,
		quoteSource: doc.data.quoteSource,
		quoteSourceUrl: doc.data.quoteSourceUrl,
		rawMarkdown: doc.raw,
		bodyMarkdown: doc.body
	}));

	const books: ContentEntry[] = booksCollection.all(opts).map((doc) => ({
		slug: doc.slug,
		drawer: 'books' as const,
		kind: 'book' as const,
		url: `/books/${doc.slug}`,
		mdUrl: `/books/${doc.slug}.md`,
		sourcePath: doc.sourcePath,
		title: doc.data.title,
		hasExplicitTitle: true,
		date: doc.data.date,
		updated: doc.data.updated,
		summary: doc.data.summary,
		note: doc.data.note,
		excerpt: doc.data.summary ?? doc.excerpt,
		tags: doc.tags,
		draft: doc.data.draft,
		unlisted: doc.data.unlisted,
		link: doc.data.link,
		readingMinutes: doc.readingMinutes,
		bookAuthor: doc.data.author,
		rating: doc.data.rating,
		rawMarkdown: doc.raw,
		bodyMarkdown: doc.body
	}));

	const recipes: ContentEntry[] = recipesCollection.all(opts).map((doc) => ({
		slug: doc.slug,
		drawer: 'recipes' as const,
		kind: 'recipe' as const,
		url: `/recipes/${doc.slug}`,
		mdUrl: `/recipes/${doc.slug}.md`,
		sourcePath: doc.sourcePath,
		title: doc.data.title,
		hasExplicitTitle: true,
		date: doc.data.date,
		updated: doc.data.updated,
		summary: doc.data.summary,
		note: doc.data.note,
		excerpt: doc.data.summary ?? doc.excerpt,
		tags: doc.tags,
		draft: doc.data.draft,
		unlisted: doc.data.unlisted,
		readingMinutes: doc.readingMinutes,
		rawMarkdown: doc.raw,
		bodyMarkdown: doc.body
	}));

	return [...posts, ...notes, ...books, ...recipes].sort((a, b) => b.date.localeCompare(a.date));
}

export function getAllEntries({
	drawer,
	includeDrafts = false,
	includeUnlisted = false
}: { drawer?: Drawer; includeDrafts?: boolean; includeUnlisted?: boolean } = {}): ContentEntry[] {
	const all = collectAll(includeDrafts).filter((e) => includeUnlisted || !e.unlisted);
	return drawer ? all.filter((e) => e.drawer === drawer) : all;
}

export function getDrawerEntries(
	drawer: Drawer,
	opts?: { includeDrafts?: boolean; includeUnlisted?: boolean }
): ContentEntry[] {
	return getAllEntries({
		drawer,
		includeDrafts: opts?.includeDrafts,
		includeUnlisted: opts?.includeUnlisted
	});
}

function stripRawMarkdown(entry: ContentEntry): Omit<ContentEntry, 'rawMarkdown' | 'bodyMarkdown'> {
	const { rawMarkdown: _raw, bodyMarkdown: _body, ...rest } = entry;
	return rest;
}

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

export async function getRenderedNotes(): Promise<RenderedContent[]> {
	const notes = getDrawerEntries('notes');
	return Promise.all(
		notes.map(async (entry) => {
			const { html, headings } = await renderMarkdown(entry.bodyMarkdown);
			return { ...stripRawMarkdown(entry), html, headings, segments: [] };
		})
	);
}

export function getAllTags(): Array<{ tag: string; count: number }> {
	const counts = new Map<string, number>();
	for (const entry of getAllEntries()) {
		for (const tag of entry.tags) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}
	for (const tool of PUBLIC_TOOLS) {
		for (const tag of tool.tags) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}
	return [...counts.entries()]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function formatMarkdownTwin(entry: ContentEntry): string {
	const lines: string[] = [];
	lines.push(`# ${entry.title}`);
	lines.push('');
	const meta: string[] = [];
	if (entry.date) meta.push(`Date: ${entry.date}`);
	if (entry.updated) meta.push(`Updated: ${entry.updated}`);
	if (entry.bookAuthor) meta.push(`Author: ${entry.bookAuthor}`);
	if (typeof entry.rating === 'number') meta.push(`Rating: ${entry.rating}/5`);
	if (entry.link) meta.push(`Link: ${entry.link}`);
	if (entry.tags.length) meta.push(`Tags: ${entry.tags.join(', ')}`);
	meta.push(`Source: https://khalido.org${entry.url}`);
	lines.push(meta.join(' | '));
	lines.push('');
	lines.push(entry.bodyMarkdown);
	lines.push('');
	return lines.join('\n');
}
