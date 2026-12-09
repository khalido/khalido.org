import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { renderMarkdown, type Heading } from './markdown.ts';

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
	excerpt: string;
	tags: string[];
	draft: boolean;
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

export interface RenderedContent extends ContentEntry {
	html: string;
	headings: Heading[];
}

const CONTENT_ROOT = path.resolve(process.cwd(), 'content');
const DRAWERS: Drawer[] = ['posts', 'notes', 'books', 'recipes'];

function normalizeSlug(fileName: string): string {
	return fileName
		.replace(/\.(md|mdx)$/i, '')
		.replace(/\/index$/i, '')
		.toLowerCase()
		.replace(/\s+/g, '-')
		.replace(/[^a-z0-9-_]/g, '');
}

function walkMarkdownFiles(dir: string): string[] {
	if (!fs.existsSync(dir)) return [];
	const results: string[] = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkMarkdownFiles(full));
		} else if (/\.(md|mdx)$/i.test(entry.name)) {
			results.push(full);
		}
	}
	return results;
}

function splitFrontmatter(raw: string): { data: Record<string, unknown>; body: string } {
	const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
	if (!match) return { data: {}, body: raw };
	const data = (parseYaml(match[1]) as Record<string, unknown> | null) ?? {};
	return { data, body: match[2] };
}

function formatDateIso(val: unknown): string {
	if (val instanceof Date && !Number.isNaN(val.getTime())) return val.toISOString().slice(0, 10);
	if (typeof val === 'string') {
		const trimmed = val.trim();
		const m = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
		if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
		const d = new Date(trimmed);
		if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
	}
	return '';
}

function stripMarkdownExcerpt(body: string, maxLen = 190): string {
	const cleaned = body
		.replace(/^:::ai[\s\S]*?^:::/gm, '')
		.replace(/```[\s\S]*?```/g, '')
		.replace(/^import .*$/gm, '')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/^#+\s+/gm, '')
		.replace(/[*_`>~]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (cleaned.length <= maxLen) return cleaned;
	return cleaned.slice(0, maxLen).replace(/\s+\S*$/, '') + '…';
}

function resolveKind(drawer: Drawer, data: Record<string, unknown>): ContentKind {
	const explicit = typeof data.kind === 'string' ? data.kind : undefined;
	if (
		explicit === 'post' ||
		explicit === 'link' ||
		explicit === 'quote' ||
		explicit === 'note' ||
		explicit === 'book' ||
		explicit === 'recipe'
	) {
		return explicit;
	}
	if (drawer === 'books') return 'book';
	if (drawer === 'recipes') return 'recipe';
	if (drawer === 'notes') {
		if (typeof data.quoteSource === 'string' && data.quoteSource) return 'quote';
		if (typeof data.link === 'string' && data.link) return 'link';
		return 'note';
	}
	return 'post';
}

function hostnameLabel(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}

// Interactive routes registered alongside markdown content so they appear in indexes, tags, RSS, and llms.txt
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
		rawMarkdown: '',
		bodyMarkdown: '',
		isInteractiveRoute: true
	}
];

function loadDrawerRaw(drawer: Drawer): ContentEntry[] {
	const dir = path.join(CONTENT_ROOT, drawer);
	const files = walkMarkdownFiles(dir);
	const seenSlugs = new Map<string, string>();
	const entries: ContentEntry[] = [];

	for (const file of files) {
		const rel = path.relative(dir, file);
		const baseName = path.basename(rel);
		const slug = normalizeSlug(baseName);
		if (seenSlugs.has(slug)) {
			throw new Error(`Duplicate normalized slug "${slug}" in ${drawer}: ${seenSlugs.get(slug)} vs ${rel}`);
		}
		seenSlugs.set(slug, rel);

		const raw = fs.readFileSync(file, 'utf8');
		const { data, body } = splitFrontmatter(raw);
		const draft = Boolean(data.draft);

		const rawTags = Array.isArray(data.tags) ? data.tags : [];
		const tags = [...new Set(rawTags.map((t) => String(t).trim()).filter(Boolean))];
		// Auto-include drawer tag for books/recipes if missing so tag pages stay complete
		if (drawer === 'books' && !tags.includes('books')) tags.push('books');
		if (drawer === 'recipes' && !tags.includes('recipes')) tags.push('recipes');

		const link = typeof data.link === 'string' && data.link.trim() ? data.link.trim() : undefined;
		const explicitTitle = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : undefined;
		const summary = typeof data.summary === 'string' && data.summary.trim() ? data.summary.trim() : undefined;
		const excerpt = summary ?? stripMarkdownExcerpt(body);
		const fallbackTitle = link ? hostnameLabel(link) : excerpt.slice(0, 64) || slug;

		const kind = resolveKind(drawer, data);
		const url = `/${drawer}/${slug}`;

		entries.push({
			slug,
			drawer,
			kind,
			url,
			mdUrl: `${url}.md`,
			sourcePath: `${drawer}/${rel}`,
			title: explicitTitle ?? fallbackTitle,
			hasExplicitTitle: Boolean(explicitTitle),
			date: formatDateIso(data.date),
			updated: formatDateIso(data.updated) || undefined,
			summary,
			excerpt,
			tags,
			draft,
			link,
			via: typeof data.via === 'string' ? data.via : undefined,
			viaTitle: typeof data.viaTitle === 'string' ? data.viaTitle : undefined,
			quoteSource: typeof data.quoteSource === 'string' ? data.quoteSource : undefined,
			quoteSourceUrl: typeof data.quoteSourceUrl === 'string' ? data.quoteSourceUrl : undefined,
			bookAuthor:
				typeof data.author === 'string' && data.author.trim()
					? data.author.trim()
					: typeof data.bookAuthor === 'string' && data.bookAuthor.trim()
						? data.bookAuthor.trim()
						: undefined,
			rating: typeof data.rating === 'number' ? data.rating : undefined,
			rawMarkdown: raw,
			bodyMarkdown: body.trim()
		});
	}

	if (drawer === 'posts') {
		entries.push(...INTERACTIVE_ENTRIES);
	}

	return entries.sort((a, b) => b.date.localeCompare(a.date));
}

let cachedAll: ContentEntry[] | null = null;

function getAllCached(): ContentEntry[] {
	if (!cachedAll) {
		cachedAll = DRAWERS.flatMap(loadDrawerRaw).sort((a, b) => b.date.localeCompare(a.date));
	}
	return cachedAll;
}

export function getAllEntries({
	drawer,
	includeDrafts = false
}: { drawer?: Drawer; includeDrafts?: boolean } = {}): ContentEntry[] {
	return getAllCached().filter((e) => {
		if (!includeDrafts && e.draft) return false;
		if (drawer && e.drawer !== drawer) return false;
		return true;
	});
}

export function getDrawerEntries(drawer: Drawer, opts?: { includeDrafts?: boolean }): ContentEntry[] {
	return getAllEntries({ drawer, includeDrafts: opts?.includeDrafts });
}

export async function getRenderedEntry(
	drawer: Drawer,
	slug: string,
	opts?: { includeDrafts?: boolean }
): Promise<RenderedContent | null> {
	const entry = getDrawerEntries(drawer, opts).find((e) => e.slug === slug && !e.isInteractiveRoute);
	if (!entry) return null;
	const { html, headings } = await renderMarkdown(entry.rawMarkdown);
	return { ...entry, html, headings };
}

export async function getRenderedNotes(): Promise<RenderedContent[]> {
	const notes = getDrawerEntries('notes');
	return Promise.all(
		notes.map(async (entry) => {
			const { html, headings } = await renderMarkdown(entry.rawMarkdown);
			return { ...entry, html, headings };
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
