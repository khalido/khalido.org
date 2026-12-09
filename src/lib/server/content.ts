import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { renderMarkdown, type Heading } from './markdown.ts';

export interface PostEntry {
	slug: string;
	drawer: 'posts';
	sourcePath: string;
	title: string;
	date: string;
	summary?: string;
	tags: string[];
	draft: boolean;
	rawMarkdown: string;
	bodyMarkdown: string;
}

export interface RenderedPost extends PostEntry {
	html: string;
	headings: Heading[];
}

const CONTENT_ROOT = path.resolve(process.cwd(), 'content');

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
	if (val instanceof Date) return val.toISOString().slice(0, 10);
	if (typeof val === 'string') return val.slice(0, 10);
	return '';
}

export function getAllPosts({ includeDrafts = false } = {}): PostEntry[] {
	const postsDir = path.join(CONTENT_ROOT, 'posts');
	const files = walkMarkdownFiles(postsDir);
	const seenSlugs = new Map<string, string>();
	const posts: PostEntry[] = [];

	for (const file of files) {
		const rel = path.relative(postsDir, file);
		// Flatten organizational subfolders like posts/dev/ into flat /posts/<slug>
		const baseName = path.basename(rel);
		const slug = normalizeSlug(baseName);
		if (seenSlugs.has(slug)) {
			throw new Error(
				`Duplicate normalized post slug "${slug}": ${seenSlugs.get(slug)} vs ${rel}`
			);
		}
		seenSlugs.set(slug, rel);

		const raw = fs.readFileSync(file, 'utf8');
		const { data, body } = splitFrontmatter(raw);
		const draft = Boolean(data.draft);
		if (draft && !includeDrafts) continue;

		const tags = Array.isArray(data.tags) ? data.tags.map(String) : [];
		posts.push({
			slug,
			drawer: 'posts',
			sourcePath: rel,
			title: typeof data.title === 'string' ? data.title : slug,
			date: formatDateIso(data.date),
			summary: typeof data.summary === 'string' ? data.summary : undefined,
			tags,
			draft,
			rawMarkdown: raw,
			bodyMarkdown: body.trim()
		});
	}

	return posts.sort((a, b) => b.date.localeCompare(a.date));
}

export async function getRenderedPost(
	slug: string,
	opts?: { includeDrafts?: boolean }
): Promise<RenderedPost | null> {
	const post = getAllPosts(opts).find((p) => p.slug === slug);
	if (!post) return null;
	const { html, headings } = await renderMarkdown(post.rawMarkdown);
	return { ...post, html, headings };
}

export function formatMarkdownTwin(post: PostEntry): string {
	const lines: string[] = [];
	lines.push(`# ${post.title}`);
	lines.push('');
	const meta: string[] = [];
	if (post.date) meta.push(`Date: ${post.date}`);
	if (post.tags.length) meta.push(`Tags: ${post.tags.join(', ')}`);
	meta.push(`Source: https://khalido.org/posts/${post.slug}`);
	lines.push(meta.join(' | '));
	lines.push('');
	lines.push(post.bodyMarkdown);
	lines.push('');
	return lines.join('\n');
}
