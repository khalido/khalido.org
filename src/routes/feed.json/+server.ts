import { getAllEntries, type ContentEntry } from '#lib/server/content.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { RequestHandler } from './$types';

export const prerender = true;

const SITE_URL = 'https://khalido.org';
const MAX_NOTE_CHARS = 240;
const MAX_UNTITLED_TITLE_CHARS = 78;

type FeedKind = 'link' | 'aside' | 'book' | 'post' | 'recipe' | 'tool';

interface FeedItem {
	id: string;
	kind: FeedKind;
	title: string;
	date: string;
	url: string;
	externalUrl?: string;
	source?: string;
	tags: string[];
	note: string;
}

interface FeedOutput {
	version: 1;
	site: 'https://khalido.org';
	generated: string;
	items: FeedItem[];
}

const HTML_ENTITIES: Record<string, string> = {
	'&amp;': '&',
	'&lt;': '<',
	'&gt;': '>',
	'&quot;': '"',
	'&#39;': "'",
	'&apos;': "'",
	'&nbsp;': ' ',
	'&mdash;': '—',
	'&ndash;': '–',
	'&hellip;': '…',
	'&ldquo;': '“',
	'&rdquo;': '”',
	'&lsquo;': '‘',
	'&rsquo;': '’'
};

function decodeEntities(text: string): string {
	return text
		.replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp|mdash|ndash|hellip|ldquo|rdquo|lsquo|rsquo);/g, (m) => HTML_ENTITIES[m] ?? m)
		.replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
		.replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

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

function normalizeTags(tags: string[]): string[] {
	const out: string[] = [];
	const seen = new Set<string>();
	for (const raw of tags) {
		const clean = normalizeTag(raw);
		if (!clean || seen.has(clean)) continue;
		seen.add(clean);
		out.push(clean);
	}
	return out;
}

function cleanInlineMarkdown(text: string): string {
	// Protect inline code spans so underscores/asterisks/angle brackets inside code aren't mangled
	const codeSpans: string[] = [];
	let out = text.replace(/`([^`]+)`/g, (_, inner: string) => {
		const token = `\u0000CODE${codeSpans.length}\u0000`;
		codeSpans.push(inner);
		return token;
	});

	out = out
		// Images -> alt text
		.replace(/!\[([^\]]*)\]\((?:[^()\s]+|\([^()]*\))+\)/g, '$1')
		// Inline links (supporting 1-level balanced parens like Wikipedia URLs) -> link text
		.replace(/\[([^\]]+)\]\((?:[^()\s]+|\([^()]*\))+\)/g, '$1')
		// Reference-style links [text][ref] -> text
		.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
		// Footnote refs [^id]
		.replace(/\[\^[^\]]+\]/g, '')
		// Autolinks <https://...> -> keep URL text rather than stripping
		.replace(/<(https?:\/\/[^>\s]+)>/g, '$1')
		// Real HTML tags only (never `a < b and c > d` or generics)
		.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?\/?>/g, '')
		// Bold / italic / strikethrough (word-boundary aware for underscores)
		.replace(/\*\*([^*]+)\*\*/g, '$1')
		.replace(/(?<!\w)__([^_]+)__(?!\w)/g, '$1')
		.replace(/\*([^*\s][^*]*?)\*/g, '$1')
		.replace(/(?<!\w)_([^_\s][^_]*?)_(?!\w)/g, '$1')
		.replace(/~~([^~]+)~~/g, '$1');

	out = decodeEntities(out);

	// Restore inline code spans verbatim
	out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx: string) => codeSpans[Number(idx)] ?? '');

	return out.replace(/\s+/g, ' ').trim();
}

function safeSlice(text: string, maxUnits: number): string {
	const chars = Array.from(text);
	return chars.length <= maxUnits ? text : chars.slice(0, maxUnits).join('');
}

function findSentenceBreak(slice: string, minPos: number): number {
	const re = /[.!?](?:\s|$)/g;
	let best = -1;
	let m: RegExpExecArray | null;
	while ((m = re.exec(slice)) !== null) {
		const idx = m.index;
		if (idx < minPos) continue;
		// Skip common abbreviations like "e.g.", "i.e.", "Dr.", "Mr.", "vs.", "No.", "St."
		const before = slice.slice(Math.max(0, idx - 4), idx + 1);
		if (/(?:^|\s)(?:e\.g\.|i\.e\.|dr\.|mr\.|ms\.|mrs\.|vs\.|no\.|st\.|etc\.)$/i.test(before)) {
			continue;
		}
		best = idx;
	}
	return best;
}

function truncatePlain(plain: string, maxChars = MAX_NOTE_CHARS): string {
	const clean = plain.replace(/\s+/g, ' ').trim();
	if (!clean) return '';

	const chars = Array.from(clean);
	if (chars.length <= maxChars) return clean;

	const slice = chars.slice(0, maxChars).join('');
	const sentenceBreak = findSentenceBreak(slice, Math.floor(maxChars * 0.45));
	if (sentenceBreak >= 0) {
		return slice.slice(0, sentenceBreak + 1).trim();
	}

	const hardLimit = maxChars - 1;
	const hardSlice = safeSlice(clean, hardLimit);
	const wordBreak = hardSlice.lastIndexOf(' ');
	const cut = wordBreak > Math.floor(maxChars * 0.5) ? hardSlice.slice(0, wordBreak) : hardSlice;
	return cut.replace(/[,;:\-—–\s]+$/, '') + '…';
}

function extractBodyNote(bodyMarkdown: string): string {
	if (!bodyMarkdown) return '';

	const paragraphs: string[] = [];
	let buf: string[] = [];
	let inList = false;

	let fenceChar = '';
	let fenceLen = 0;
	let inAiBlock = false;
	let inComponentTag = false;

	const flush = () => {
		if (!buf.length) return;
		const joined = buf.join(inList ? '; ' : ' ').trim();
		buf = [];
		inList = false;
		const plain = cleanInlineMarkdown(joined);
		if (plain) paragraphs.push(plain);
	};

	const lines = bodyMarkdown.split(/\r?\n/);
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i].trim();

		// 1. Track fenced code blocks first so literal :::ai examples inside fences don't break parsing
		const fenceMatch = line.match(/^(`{3,}|~{3,})/);
		if (fenceChar) {
			if (fenceMatch && fenceMatch[1][0] === fenceChar && fenceMatch[1].length >= fenceLen && line.slice(fenceMatch[1].length).trim() === '') {
				fenceChar = '';
				fenceLen = 0;
			}
			continue;
		}
		if (fenceMatch) {
			flush();
			fenceChar = fenceMatch[1][0];
			fenceLen = fenceMatch[1].length;
			continue;
		}

		// 2. Skip :::ai blocks so notes stay in KO's own voice
		if (inAiBlock) {
			if (/^:::\s*$/.test(line)) inAiBlock = false;
			continue;
		}
		if (/^:::ai\b/.test(line)) {
			flush();
			inAiBlock = true;
			continue;
		}

		// 3. Skip PascalCase Svelte/MDX embed tags (single-line or multi-line)
		if (inComponentTag) {
			if (line.includes('/>') || /^<\/[A-Z]/.test(line)) inComponentTag = false;
			continue;
		}
		if (/^<[A-Z][A-Za-z0-9]*\b/.test(line)) {
			flush();
			if (!line.includes('/>') && !/<\/[A-Z][A-Za-z0-9]*>/.test(line)) {
				inComponentTag = true;
			}
			continue;
		}

		if (!line) {
			flush();
			continue;
		}

		// Skip setext heading underline right after a single-line paragraph
		if (/^[=-]{3,}$/.test(line)) {
			if (buf.length === 1 && !inList) buf = [];
			else flush();
			continue;
		}

		// Skip ATX headings, horizontal rules, tables, bare images, footnote/ref defs, bare URLs, TODOs
		if (
			/^#{1,6}\s/.test(line) ||
			/^[-*_]{3,}$/.test(line) ||
			line.startsWith('|') ||
			/^!\[.*\]\(.*\)$/.test(line) ||
			/^\[\^[^\]]+\]:/.test(line) ||
			/^\[[^\]]+\]:\s+\S+/.test(line) ||
			/^https?:\/\/\S+$/.test(line) ||
			/^TODO\b/i.test(line)
		) {
			flush();
			continue;
		}

		const isListItem = /^[-*+]\s+/.test(line) || /^\d+\.\s+/.test(line);
		if (isListItem && buf.length > 0 && !inList) {
			flush();
		}
		if (isListItem) inList = true;

		const cleanedLine = line.replace(/^>+\s*/, '').replace(/^[-*+]\s+/, '').replace(/^\d+\.\s+/, '');
		if (cleanedLine) buf.push(cleanedLine);
	}
	flush();

	if (!paragraphs.length) return '';

	// Combine first 1–2 paragraphs when the first is short (or ends with a colon intro)
	let candidate = paragraphs[0];
	if ((candidate.length < 110 || candidate.endsWith(':')) && paragraphs.length > 1) {
		const sep = candidate.endsWith(':') ? ' ' : ' ';
		const combined = `${candidate}${sep}${paragraphs[1]}`;
		if (combined.length <= MAX_NOTE_CHARS + 80) {
			candidate = combined;
		} else if (candidate.endsWith(':')) {
			// Avoid leaving a dangling colon intro if the following paragraph won't fit
			candidate = candidate.replace(/:$/, '.');
		}
	}

	return truncatePlain(candidate, MAX_NOTE_CHARS);
}

function hostnameLabel(url: string): string | undefined {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return undefined;
	}
}

function deriveKind(entry: ContentEntry): FeedKind {
	if (entry.drawer === 'books') return 'book';
	if (entry.drawer === 'recipes') return 'recipe';
	if (entry.drawer === 'notes') {
		return entry.kind === 'link' || Boolean(entry.link) ? 'link' : 'aside';
	}
	return 'post';
}

function deriveSource(
	entry: ContentEntry,
	kind: FeedKind,
	externalUrl?: string
): string | undefined {
	if (entry.bookAuthor) return cleanInlineMarkdown(entry.bookAuthor);
	if (entry.quoteSource && !entry.link) return cleanInlineMarkdown(entry.quoteSource);

	// Conservative fallback for book titles written as "Title by First Last" when author frontmatter is omitted
	if (kind === 'book') {
		const m = entry.title.match(/\s+by\s+([A-Z][a-zA-Z.'-]+(?:\s+[A-Z][a-zA-Z.'-]+){1,2})$/);
		if (m) return m[1].trim();
	}

	// Destination host takes precedence over aggregator viaTitle
	if (externalUrl) return hostnameLabel(externalUrl);
	if (entry.quoteSource) return cleanInlineMarkdown(entry.quoteSource);
	if (entry.viaTitle) return cleanInlineMarkdown(entry.viaTitle);
	return undefined;
}

function findFirstSentenceEnd(text: string, minPos = 12): number {
	const re = /[.!?](?:\s|$)/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(text)) !== null) {
		const idx = m.index;
		if (idx < minPos) continue;
		const before = text.slice(Math.max(0, idx - 4), idx + 1);
		if (/(?:^|\s)(?:e\.g\.|i\.e\.|dr\.|mr\.|ms\.|mrs\.|vs\.|no\.|st\.|etc\.)$/i.test(before)) {
			continue;
		}
		return idx;
	}
	return -1;
}

function deriveTitle(entry: ContentEntry, note: string): string {
	if (entry.hasExplicitTitle) return cleanInlineMarkdown(entry.title);
	if (note) {
		const sentenceEnd = findFirstSentenceEnd(note, 12);
		const first = sentenceEnd >= 0 ? note.slice(0, sentenceEnd + 1).trim() : note;
		return truncatePlain(first, MAX_UNTITLED_TITLE_CHARS);
	}
	return cleanInlineMarkdown(entry.title);
}

function toFeedItem(entry: ContentEntry): FeedItem {
	const tags = normalizeTags(entry.tags);
	const kind = deriveKind(entry);
	const id = entry.url.replace(/^\/+/, '');
	const url = `${SITE_URL}${entry.url.startsWith('/') ? entry.url : `/${entry.url}`}`;
	const externalUrl = entry.link || entry.quoteSourceUrl || undefined;
	const source = deriveSource(entry, kind, externalUrl);
	const note =
		(entry.note ? truncatePlain(cleanInlineMarkdown(entry.note)) : '') ||
		(entry.summary ? truncatePlain(cleanInlineMarkdown(entry.summary)) : '') ||
		extractBodyNote(entry.bodyMarkdown) ||
		(entry.excerpt ? truncatePlain(cleanInlineMarkdown(entry.excerpt)) : '');
	const title = deriveTitle(entry, note);

	return {
		id,
		kind,
		title,
		date: entry.date,
		url,
		...(externalUrl ? { externalUrl } : {}),
		...(source ? { source } : {}),
		tags,
		note
	};
}

export const GET: RequestHandler = () => {
	const entries = getAllEntries();

	const toolItems: FeedItem[] = PUBLIC_TOOLS.map((t) => ({
		id: `tools/${t.slug}`,
		kind: 'tool',
		title: cleanInlineMarkdown(t.name),
		date: t.date,
		url: `${SITE_URL}/tools/${t.slug}`,
		tags: normalizeTags(t.tags),
		note: truncatePlain(cleanInlineMarkdown(t.desc))
	}));

	const items = [...entries.map(toFeedItem), ...toolItems].sort(
		(a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
	);

	const payload: FeedOutput = {
		version: 1,
		site: SITE_URL,
		generated: new Date().toISOString(),
		items
	};

	return new Response(JSON.stringify(payload, null, 2), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'access-control-allow-origin': '*',
			'cache-control': 'public, max-age=3600'
		}
	});
};
