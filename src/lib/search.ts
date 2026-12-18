import type Fuse from 'fuse.js';
import type { FuseResultMatch } from 'fuse.js';

export type SearchDrawer = 'posts' | 'notes' | 'books' | 'recipes' | 'tools';

export interface SearchDoc {
	id: string;
	drawer: SearchDrawer;
	kind: string;
	title: string;
	url: string;
	date: string;
	tags: string[];
	excerpt: string;
	bookAuthor?: string;
	rating?: number;
	body: string;
}

export interface SearchTag {
	tag: string;
	count: number;
}

export interface SearchIndexPayload {
	docs: SearchDoc[];
	tags: SearchTag[];
}

export interface SnippetPart {
	text: string;
	mark: boolean;
}

export interface SearchHit {
	doc: SearchDoc;
	score: number;
	snippet: SnippetPart[] | null;
	matchedInBody: boolean;
}

export interface ParsedQuery {
	tagFilters: string[];
	text: string;
	trailingTagPrefix: string | null;
}

export interface SearchOutput {
	hits: SearchHit[];
	suggestedTags: SearchTag[];
	parsed: ParsedQuery;
}

interface LoadedEngine {
	docs: SearchDoc[];
	tags: SearchTag[];
	fuse: Fuse<SearchDoc>;
	tagFuse: Fuse<SearchTag>;
}

let enginePromise: Promise<LoadedEngine> | null = null;
let loadedEngine: LoadedEngine | null = null;

export function isSearchReady(): boolean {
	return loadedEngine !== null;
}

export function loadSearchEngine(): Promise<LoadedEngine> {
	if (loadedEngine) return Promise.resolve(loadedEngine);
	if (!enginePromise) {
		enginePromise = Promise.all([
			import('fuse.js'),
			fetch('/search-index.json').then((res) => {
				if (!res.ok) throw new Error(`Search index HTTP ${res.status}`);
				return res.json() as Promise<SearchIndexPayload>;
			})
		])
			.then(([{ default: FuseCtor }, payload]) => {
				const fuse = new FuseCtor(payload.docs, {
					useTokenSearch: true,
					tokenMatch: 'all',
					ignoreLocation: true,
					ignoreDiacritics: true,
					includeScore: true,
					includeMatches: true,
					threshold: 0.25,
					minMatchCharLength: 2,
					keys: [
						{ name: 'title', weight: 3.0 },
						{ name: 'tags', weight: 2.6 },
						{ name: 'bookAuthor', weight: 2.0 },
						{ name: 'excerpt', weight: 1.4 },
						{ name: 'body', weight: 1.0 }
					]
				});

				const tagFuse = new FuseCtor(payload.tags, {
					threshold: 0.35,
					ignoreLocation: true,
					keys: ['tag']
				});

				loadedEngine = { docs: payload.docs, tags: payload.tags, fuse, tagFuse };
				return loadedEngine;
			})
			.catch((err) => {
				enginePromise = null;
				throw err;
			});
	}
	return enginePromise;
}

/**
 * Parse inline `#tag` tokens out of a search query.
 * - Completed `#tag` (or `#tag` followed by space / exact tag match) filters by tag.
 * - A trailing partial `#py` also exposes `trailingTagPrefix` for tag autocomplete chips.
 */
export function parseSearchQuery(raw: string, knownTags?: Set<string>): ParsedQuery {
	const trimmed = raw.trim();
	if (!trimmed) return { tagFilters: [], text: '', trailingTagPrefix: null };

	const tokens = trimmed.split(/\s+/);
	const tagFilters: string[] = [];
	const textTokens: string[] = [];
	let trailingTagPrefix: string | null = null;

	const endsWithSpace = /\s$/.test(raw);

	tokens.forEach((tok, idx) => {
		if (tok.startsWith('#') && tok.length > 1) {
			const clean = tok.slice(1).toLowerCase();
			const isLast = idx === tokens.length - 1;
			if (isLast && !endsWithSpace && knownTags && !knownTags.has(clean)) {
				trailingTagPrefix = clean;
			} else if (!tagFilters.includes(clean)) {
				tagFilters.push(clean);
			}
		} else if (tok === '#') {
			if (idx === tokens.length - 1) trailingTagPrefix = '';
		} else {
			textTokens.push(tok);
		}
	});

	return {
		tagFilters,
		text: textTokens.join(' '),
		trailingTagPrefix
	};
}

/** Toggle a `#tag` token cleanly inside a raw query string. */
export function toggleTagInQuery(raw: string, tag: string): string {
	const lower = tag.toLowerCase();
	const tokens = raw.trim().split(/\s+/).filter(Boolean);
	const existingIdx = tokens.findIndex((t) => t.toLowerCase() === `#${lower}`);

	if (existingIdx >= 0) {
		tokens.splice(existingIdx, 1);
		return tokens.join(' ');
	}

	// Replace a partial trailing `#foo` if user clicked an autocomplete suggestion
	if (tokens.length > 0 && tokens[tokens.length - 1].startsWith('#')) {
		const lastClean = tokens[tokens.length - 1].slice(1).toLowerCase();
		if (lower.startsWith(lastClean) && lower !== lastClean) {
			tokens[tokens.length - 1] = `#${tag}`;
			return `${tokens.join(' ')} `;
		}
	}

	return [...tokens, `#${tag}`].join(' ') + ' ';
}

function buildHighlightedSnippet(
	text: string,
	indices: ReadonlyArray<readonly [number, number]>,
	windowChars = 150
): SnippetPart[] {
	if (!text || !indices.length) return [];

	// Merge overlapping or adjacent highlight spans
	const sorted = [...indices].sort((a, b) => a[0] - b[0]);
	const merged: [number, number][] = [];
	for (const [s, e] of sorted) {
		if (merged.length && s <= merged[merged.length - 1][1] + 1) {
			merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
		} else {
			merged.push([s, e]);
		}
	}

	// Pick the densest window of matches (breaks ties toward earliest match)
	let bestStart = merged[0][0];
	let bestCount = 0;
	let right = 0;
	for (let left = 0; left < merged.length; left++) {
		const winStart = merged[left][0];
		while (right < merged.length && merged[right][1] - winStart <= windowChars - 20) {
			right++;
		}
		const count = right - left;
		if (count > bestCount) {
			bestCount = count;
			bestStart = winStart;
		}
	}

	const rawStart = Math.max(0, bestStart - 40);
	const start = rawStart === 0 ? 0 : Math.max(0, text.indexOf(' ', rawStart) + 1 || rawStart);
	let end = Math.min(text.length, start + windowChars);
	if (end < text.length) {
		const nextSpace = text.indexOf(' ', end);
		if (nextSpace > 0 && nextSpace - end < 20) end = nextSpace;
	}

	const parts: SnippetPart[] = [];
	if (start > 0) parts.push({ text: '…', mark: false });

	let cursor = start;
	for (const [ms, me] of merged) {
		const hitStart = Math.max(ms, start);
		const hitEnd = Math.min(me + 1, end);
		if (hitEnd <= cursor || hitStart >= end) continue;
		if (hitStart > cursor) {
			parts.push({ text: text.slice(cursor, hitStart), mark: false });
		}
		parts.push({ text: text.slice(hitStart, hitEnd), mark: true });
		cursor = hitEnd;
	}

	if (cursor < end) {
		parts.push({ text: text.slice(cursor, end), mark: false });
	}
	if (end < text.length) parts.push({ text: '…', mark: false });

	return parts;
}

function extractBestSnippet(
	doc: SearchDoc,
	matches?: ReadonlyArray<FuseResultMatch>
): { snippet: SnippetPart[] | null; matchedInBody: boolean } {
	if (!matches?.length) return { snippet: null, matchedInBody: false };

	const bodyMatch = matches.find((m) => m.key === 'body' && m.indices.length > 0);
	const titleOrTagMatch = matches.some((m) => m.key === 'title' || m.key === 'tags');

	if (bodyMatch && !titleOrTagMatch) {
		return {
			snippet: buildHighlightedSnippet(doc.body, bodyMatch.indices),
			matchedInBody: true
		};
	}

	const excerptMatch = matches.find((m) => m.key === 'excerpt' && m.indices.length > 0);
	if (excerptMatch) {
		return {
			snippet: buildHighlightedSnippet(doc.excerpt, excerptMatch.indices, 170),
			matchedInBody: false
		};
	}

	if (bodyMatch) {
		return {
			snippet: buildHighlightedSnippet(doc.body, bodyMatch.indices),
			matchedInBody: true
		};
	}

	return { snippet: null, matchedInBody: false };
}

export function runSearch(
	engine: LoadedEngine,
	rawQuery: string,
	drawerFilter: 'all' | SearchDrawer = 'all',
	limit = 60
): SearchOutput {
	const knownTags = new Set(engine.tags.map((t) => t.tag.toLowerCase()));
	const parsed = parseSearchQuery(rawQuery, knownTags);

	// 1. Smart tag suggestions: trigger on `#prefix` OR on single/short text terms matching tag names
	let suggestedTags: SearchTag[] = [];
	if (parsed.trailingTagPrefix !== null) {
		if (parsed.trailingTagPrefix === '') {
			suggestedTags = engine.tags
				.filter((t) => !parsed.tagFilters.includes(t.tag.toLowerCase()))
				.slice(0, 8);
		} else {
			suggestedTags = engine.tagFuse
				.search(parsed.trailingTagPrefix, { limit: 8 })
				.map((r) => r.item)
				.filter((t) => !parsed.tagFilters.includes(t.tag.toLowerCase()));
		}
	} else if (parsed.text.length >= 2) {
		const lowerText = parsed.text.toLowerCase();
		const direct = engine.tags.filter(
			(t) =>
				!parsed.tagFilters.includes(t.tag.toLowerCase()) &&
				(t.tag.toLowerCase().includes(lowerText) || lowerText.includes(t.tag.toLowerCase()))
		);
		const fuzzy = engine.tagFuse
			.search(parsed.text, { limit: 5 })
			.map((r) => r.item)
			.filter((t) => !parsed.tagFilters.includes(t.tag.toLowerCase()));
		const seen = new Set<string>();
		for (const t of [...direct, ...fuzzy]) {
			if (seen.has(t.tag)) continue;
			seen.add(t.tag);
			suggestedTags.push(t);
			if (suggestedTags.length >= 6) break;
		}
	}

	const matchesFilters = (doc: SearchDoc) => {
		if (drawerFilter !== 'all' && doc.drawer !== drawerFilter) return false;
		if (parsed.tagFilters.length > 0) {
			const docTags = new Set(doc.tags.map((t) => t.toLowerCase()));
			for (const req of parsed.tagFilters) {
				if (!docTags.has(req)) return false;
			}
		}
		return true;
	};

	// 2. If only tag/drawer filters (no free text), return matching docs sorted by date
	if (!parsed.text) {
		const hits: SearchHit[] = engine.docs
			.filter(matchesFilters)
			.slice(0, limit)
			.map((doc) => ({ doc, score: 0, snippet: null, matchedInBody: false }));
		return { hits, suggestedTags, parsed };
	}

	// 3. Full-text fuzzy TF-IDF TokenSearch via Fuse 7.6
	const rawResults = engine.fuse.search(parsed.text);
	const hits: SearchHit[] = [];
	for (const r of rawResults) {
		if (!matchesFilters(r.item)) continue;
		const { snippet, matchedInBody } = extractBestSnippet(r.item, r.matches);
		hits.push({
			doc: r.item,
			score: r.score ?? 1,
			snippet,
			matchedInBody
		});
		if (hits.length >= limit) break;
	}

	return { hits, suggestedTags, parsed };
}
