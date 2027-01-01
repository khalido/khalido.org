import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

export interface SplitFrontmatterResult {
	data: Record<string, unknown>;
	body: string;
}

/**
 * Split YAML frontmatter from a markdown document once.
 */
export function splitFrontmatter(raw: string): SplitFrontmatterResult {
	const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
	if (!match) return { data: {}, body: raw };
	const parsed = parseYaml(match[1]);
	const data =
		parsed && typeof parsed === 'object' && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: {};
	return { data, body: match[2] };
}

/**
 * Default filename-to-slug normalizer (lowercased kebab-case, strips extension and `/index`).
 */
export function normalizeSlug(filePath: string): string {
	const clean = filePath.replace(/\\/g, '/');
	const withoutIndex = clean.replace(/\/index\.(md|mdx)$/i, '');
	const base = withoutIndex.split('/').pop() ?? withoutIndex;
	return base
		.replace(/\.(md|mdx)$/i, '')
		.toLowerCase()
		.replace(/\s+/g, '-')
		.replace(/[^a-z0-9-_]/g, '');
}

/**
 * Strict ISO calendar date schema (YYYY-MM-DD).
 * Accepts YAML-parsed Date objects or strict YYYY-MM-DD strings and normalizes to YYYY-MM-DD.
 */
export const isoDateSchema = z.preprocess((val) => {
	if (val instanceof Date && !Number.isNaN(val.getTime())) {
		return val.toISOString().slice(0, 10);
	}
	if (typeof val === 'string') return val.trim();
	return val;
}, z.iso.date());

/**
 * Strip markdown syntax into a plain-text excerpt.
 */
export function stripMarkdownExcerpt(body: string, maxLen = 230): string {
	const cleaned = body
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/^:::ai[\s\S]*?^:::/gm, '')
		.replace(/^[ \t]*<[A-Z][A-Za-z0-9]*[^>]*\/>[ \t]*$/gm, '')
		.replace(/```[\s\S]*?```/g, '')
		.replace(/^import .*$/gm, '')
		.replace(/^TODO\b.*$/gim, '')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replace(/^#+\s+/gm, '')
		.replace(/[*_`>~]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (cleaned.length <= maxLen) return cleaned;
	return cleaned.slice(0, maxLen).replace(/\s+\S*$/, '').replace(/[.,;:!?…]+$/, '') + '…';
}

/**
 * Estimate word count and reading time in minutes.
 */
export function estimateReadingTime(
	body: string,
	wordsPerMinute = 200
): { words: number; minutes: number } {
	const plain = body
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/`[^`]+`/g, ' ')
		.replace(/[#>*_~\[\]()]/g, ' ')
		.trim();
	const words = plain ? plain.split(/\s+/).length : 0;
	return { words, minutes: Math.max(1, Math.ceil(words / wordsPerMinute)) };
}
