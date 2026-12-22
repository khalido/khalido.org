import { z } from 'zod';
import { defineCollection, isoDateSchema, normalizeSlug } from '#lib/content-kit/index.ts';

function normalizeTag(tag: string): string {
	return tag
		.trim()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-|-$/g, '');
}

const tagsSchema = z
	.array(z.string().trim().min(1))
	.default([])
	.transform((list) => [...new Set(list.map(normalizeTag).filter(Boolean))]);

function hostnameLabel(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}

function firstSentenceTitle(text: string, maxLen = 78): string {
	const clean = text.replace(/\s+/g, ' ').trim();
	if (!clean) return '';
	const re = /[.!?](?:\s|$)/g;
	let m: RegExpExecArray | null;
	let candidate = clean;
	while ((m = re.exec(clean)) !== null) {
		if (m.index < 12) continue;
		const before = clean.slice(Math.max(0, m.index - 4), m.index + 1);
		if (/(?:^|\s)(?:e\.g\.|i\.e\.|dr\.|mr\.|ms\.|mrs\.|vs\.|no\.|st\.|etc\.)$/i.test(before)) {
			continue;
		}
		candidate = clean.slice(0, m.index + 1).trim();
		break;
	}
	if (candidate.length <= maxLen) return candidate;
	const sliced = candidate.slice(0, maxLen - 1);
	const cut = sliced.lastIndexOf(' ');
	const trimmed = cut > Math.floor(maxLen * 0.5) ? sliced.slice(0, cut) : sliced;
	return trimmed.replace(/[,;:\-—–\s]+$/, '') + '…';
}

const byDateDesc = <T extends { data: { date: string } }>(a: T, b: T) =>
	b.data.date.localeCompare(a.data.date);

/**
 * Astro-style content collections powered by Vite `import.meta.glob` + Zod v4.
 * Every frontmatter typo or invalid date fails the build immediately with the file path.
 * Uses zero `node:fs` — full Vite HMR on `.md` edits and Cloudflare Workers compatible.
 */

export const postsCollection = defineCollection({
	name: 'posts',
	files: import.meta.glob<string>('/content/posts/**/*.md', {
		query: '?raw',
		import: 'default',
		eager: true
	}),
	schema: z.strictObject({
		title: z.string().trim().min(1),
		date: isoDateSchema,
		updated: isoDateSchema.optional(),
		summary: z.string().trim().min(1).optional(),
		note: z.string().trim().min(1).optional(),
		tags: tagsSchema,
		draft: z.boolean().default(false),
		unlisted: z.boolean().default(false),
		toc: z.boolean().optional(),
		image: z.string().trim().optional()
	}),
	sort: byDateDesc
});

export const notesCollection = defineCollection({
	name: 'notes',
	files: import.meta.glob<string>('/content/notes/**/*.md', {
		query: '?raw',
		import: 'default',
		eager: true
	}),
	slug: (filePath) => normalizeSlug(filePath).replace(/^\d{4}-\d{2}-\d{2}-/, ''),
	schema: z.strictObject({
		title: z.string().trim().min(1).optional(),
		date: isoDateSchema,
		updated: isoDateSchema.optional(),
		summary: z.string().trim().min(1).optional(),
		note: z.string().trim().min(1).optional(),
		tags: tagsSchema,
		draft: z.boolean().default(false),
		unlisted: z.boolean().default(false),
		link: z.string().trim().url().optional(),
		via: z.string().trim().url().optional(),
		viaTitle: z.string().trim().optional(),
		quoteSource: z.string().trim().optional(),
		quoteSourceUrl: z.string().trim().url().optional(),
		kind: z.enum(['link', 'quote', 'note']).optional()
	}),
	transform: (doc) => {
		const base = doc.sourcePath.split('/').pop() ?? '';
		const datePrefix = base.match(/^(\d{4}-\d{2}-\d{2})-/);
		if (datePrefix && datePrefix[1] !== doc.data.date) {
			throw new Error(
				`[content-kit:notes] Filename date "${datePrefix[1]}" does not match frontmatter date "${doc.data.date}" in ${doc.sourcePath}`
			);
		}
		const kind =
			doc.data.kind ??
			(doc.data.quoteSource ? 'quote' : doc.data.link ? 'link' : ('note' as const));
		const fallbackTitle = firstSentenceTitle(doc.data.summary ?? doc.data.note ?? doc.excerpt);
		const displayTitle =
			doc.data.title ??
			(fallbackTitle || (doc.data.link ? hostnameLabel(doc.data.link) : doc.slug));
		return { kind, displayTitle, hasExplicitTitle: Boolean(doc.data.title) };
	},
	sort: byDateDesc
});

export const booksCollection = defineCollection({
	name: 'books',
	files: import.meta.glob<string>('/content/books/**/*.md', {
		query: '?raw',
		import: 'default',
		eager: true
	}),
	schema: z.strictObject({
		title: z.string().trim().min(1),
		author: z.string().trim().min(1).optional(),
		date: isoDateSchema,
		updated: isoDateSchema.optional(),
		rating: z.number().min(0).max(5).optional(),
		isbn: z.union([z.string(), z.number()]).optional(),
		summary: z.string().trim().min(1).optional(),
		note: z.string().trim().min(1).optional(),
		link: z.string().trim().url().optional(),
		tags: tagsSchema,
		draft: z.boolean().default(false),
		unlisted: z.boolean().default(false)
	}),
	transform: (doc) => ({
		tags: doc.data.tags.includes('books') ? doc.data.tags : [...doc.data.tags, 'books']
	}),
	sort: byDateDesc
});

export const recipesCollection = defineCollection({
	name: 'recipes',
	files: import.meta.glob<string>('/content/recipes/**/*.md', {
		query: '?raw',
		import: 'default',
		eager: true
	}),
	schema: z.strictObject({
		title: z.string().trim().min(1),
		date: isoDateSchema,
		updated: isoDateSchema.optional(),
		summary: z.string().trim().min(1).optional(),
		note: z.string().trim().min(1).optional(),
		tags: tagsSchema,
		draft: z.boolean().default(false),
		unlisted: z.boolean().default(false)
	}),
	transform: (doc) => ({
		tags: doc.data.tags.includes('recipes') ? doc.data.tags : [...doc.data.tags, 'recipes']
	}),
	sort: byDateDesc
});
