import { z } from 'zod';
import {
	estimateReadingTime,
	normalizeSlug,
	splitFrontmatter,
	stripMarkdownExcerpt
} from './frontmatter.ts';

export interface BaseDocument<TData> {
	/** Normalized URL slug derived from filename */
	slug: string;
	/** Source path key from import.meta.glob (e.g. `/content/posts/foo.md`) */
	sourcePath: string;
	/** Validated frontmatter data */
	data: TData;
	/** Markdown body with frontmatter stripped */
	body: string;
	/** Full original markdown file contents */
	raw: string;
	/** Auto-generated plain-text excerpt */
	excerpt: string;
	/** Estimated word count */
	words: number;
	/** Estimated reading time (minutes) */
	readingMinutes: number;
}

export type CollectionDocument<TData, TExtra> = BaseDocument<TData> & TExtra;

export interface CollectionOptions<TSchema extends z.ZodType, TExtra = Record<string, never>> {
	/** Collection name (used in validation error messages) */
	name: string;
	/**
	 * Raw markdown map from Vite:
	 * `import.meta.glob<string>('/content/posts/**\/*.md', { query: '?raw', import: 'default', eager: true })`
	 */
	files: Record<string, string>;
	/** Zod schema applied to every file's frontmatter (use `z.strictObject(...)` to catch typos) */
	schema: TSchema;
	/** Optional custom slug builder (defaults to normalized filename) */
	slug?: (filePath: string) => string;
	/** Optional draft detector (defaults to checking `Boolean(data.draft)`) */
	isDraft?: (doc: BaseDocument<z.infer<TSchema>>) => boolean;
	/** Optional computed fields merged onto every document */
	transform?: (doc: BaseDocument<z.infer<TSchema>>) => TExtra;
	/** Optional default sort comparator */
	sort?: (
		a: CollectionDocument<z.infer<TSchema>, TExtra>,
		b: CollectionDocument<z.infer<TSchema>, TExtra>
	) => number;
}

export interface Collection<TData, TExtra> {
	readonly name: string;
	/** Return all entries (excludes drafts by default) */
	all(opts?: { includeDrafts?: boolean }): CollectionDocument<TData, TExtra>[];
	/** Look up one entry by slug */
	bySlug(slug: string, opts?: { includeDrafts?: boolean }): CollectionDocument<TData, TExtra> | undefined;
	/** Ready for SvelteKit's `export const entries` in `[slug]/+page.server.ts` */
	entries(opts?: { includeDrafts?: boolean }): Array<{ slug: string }>;
}

function isIgnoredPath(filePath: string): boolean {
	return filePath
		.replace(/\\/g, '/')
		.split('/')
		.some((seg) => seg.startsWith('_') || (seg.startsWith('.') && seg !== '.' && seg !== '..'));
}

/**
 * Astro-inspired typed content collection for SvelteKit + Vite.
 * Validates all frontmatter at load/build time with Zod and fails fast with file paths.
 * Uses zero `node:fs` — works in dev with full Vite HMR, prerender builds, and edge Workers.
 */
export function defineCollection<
	TSchema extends z.ZodType,
	TExtra extends Record<string, unknown> = Record<string, never>
>(options: CollectionOptions<TSchema, TExtra>): Collection<z.infer<TSchema>, TExtra> {
	type TData = z.infer<TSchema>;
	type Doc = CollectionDocument<TData, TExtra>;

	const slugFn = options.slug ?? normalizeSlug;
	const isDraftFn =
		options.isDraft ??
		((doc: BaseDocument<TData>) => {
			const d = doc.data as Record<string, unknown>;
			return Boolean(d?.draft);
		});

	const seenSlugs = new Map<string, string>();
	const docs: Array<{ doc: Doc; draft: boolean }> = [];

	for (const [filePath, raw] of Object.entries(options.files)) {
		if (isIgnoredPath(filePath)) continue;

		const slug = slugFn(filePath);
		const prev = seenSlugs.get(slug);
		if (prev) {
			throw new Error(
				`[content-kit:${options.name}] Duplicate slug "${slug}": ${prev} vs ${filePath}`
			);
		}
		seenSlugs.set(slug, filePath);

		const { data: rawData, body } = splitFrontmatter(raw);
		const parsed = options.schema.safeParse(rawData);
		if (!parsed.success) {
			throw new Error(
				`[content-kit:${options.name}] Invalid frontmatter in ${filePath}:\n${z.prettifyError(parsed.error)}`
			);
		}

		const trimmedBody = body.trim();
		const { words, minutes } = estimateReadingTime(trimmedBody);
		const base: BaseDocument<TData> = {
			slug,
			sourcePath: filePath.replace(/^\/+/, ''),
			data: parsed.data,
			body: trimmedBody,
			raw,
			excerpt: stripMarkdownExcerpt(trimmedBody),
			words,
			readingMinutes: minutes
		};

		const extra = options.transform ? options.transform(base) : ({} as TExtra);
		const doc = { ...base, ...extra } as Doc;
		docs.push({ doc, draft: isDraftFn(base) });
	}

	if (options.sort) {
		const sortFn = options.sort;
		docs.sort((a, b) => sortFn(a.doc, b.doc));
	}

	return {
		name: options.name,
		all(opts) {
			const includeDrafts = opts?.includeDrafts ?? false;
			return docs.filter((item) => includeDrafts || !item.draft).map((item) => item.doc);
		},
		bySlug(slug, opts) {
			const includeDrafts = opts?.includeDrafts ?? false;
			const found = docs.find((item) => item.doc.slug === slug && (includeDrafts || !item.draft));
			return found?.doc;
		},
		entries(opts) {
			return this.all(opts).map((doc) => ({ slug: doc.slug }));
		}
	};
}
