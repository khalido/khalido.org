import { z } from 'zod';
import { defineCollection, isoDateSchema } from '#lib/content-kit/index.ts';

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
		const kind =
			doc.data.kind ??
			(doc.data.quoteSource ? 'quote' : doc.data.link ? 'link' : ('note' as const));
		const displayTitle =
			doc.data.title ??
			(doc.data.link ? hostnameLabel(doc.data.link) : doc.excerpt.slice(0, 64) || doc.slug);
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
