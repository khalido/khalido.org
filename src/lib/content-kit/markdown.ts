import { defineMdastPlugin, markdownToHtml } from 'satteri';
import { createHighlighterCore, type HighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import githubLight from 'shiki/dist/themes/github-light.mjs';
import langBash from 'shiki/dist/langs/bash.mjs';
import langCss from 'shiki/dist/langs/css.mjs';
import langDiff from 'shiki/dist/langs/diff.mjs';
import langHtml from 'shiki/dist/langs/html.mjs';
import langJavascript from 'shiki/dist/langs/javascript.mjs';
import langJson from 'shiki/dist/langs/json.mjs';
import langJsonc from 'shiki/dist/langs/jsonc.mjs';
import langMarkdown from 'shiki/dist/langs/markdown.mjs';
import langPython from 'shiki/dist/langs/python.mjs';
import langSql from 'shiki/dist/langs/sql.mjs';
import langSvelte from 'shiki/dist/langs/svelte.mjs';
import langToml from 'shiki/dist/langs/toml.mjs';
import langTypescript from 'shiki/dist/langs/typescript.mjs';
import langYaml from 'shiki/dist/langs/yaml.mjs';
import { decodeHtmlEntities } from '#lib/text-utils.ts';
import type { Heading, MarkdownSegment } from './types.ts';

export interface RenderedMarkdown {
	html: string;
	headings: Heading[];
	segments: MarkdownSegment[];
}

export interface MarkdownRendererOptions {
	/** Render single newlines as <br> (Obsidian/GitHub style). Default: true */
	softBreaks?: boolean;
	/** Support `:::ai` container directives as `.ai-block`. Default: true */
	aiBlocks?: boolean;
	/** Shiki theme name. Default: 'github-light' */
	theme?: string;
	/** Additional language aliases (e.g. `{ py: 'python' }`) */
	langAlias?: Record<string, string>;
	/**
	 * Convert fenced code blocks tagged with `run` / `live` (e.g. ```` ```js run title="Demo" ````)
	 * into `{ type: 'embed', name: 'CodeRunner', props }` segments. Default: true
	 */
	runnableCodeBlocks?: boolean;
	/**
	 * Parse standalone PascalCase MDX/MDsveX component tags (e.g. `<Chart src="..." height={280} />`,
	 * `<YouTube id="..." />`) into embed segments. Default: true
	 */
	jsxComponents?: boolean;
	/**
	 * Auto-convert standalone bare YouTube URLs on their own line into click-to-play `<YouTube />`
	 * embeds while keeping clean URLs in raw Markdown / Obsidian. Default: true
	 */
	autoYouTubeEmbeds?: boolean;
	/**
	 * Auto-convert standalone bare X/Twitter status URLs on their own line into compact `<Tweet />`
	 * embeds (`max-w-[520px]`, fallback link if blocked). Default: true
	 */
	autoTweetEmbeds?: boolean;
}

const DEFAULT_LANG_ALIAS: Record<string, string> = {
	ai: 'text',
	gitignore: 'text',
	plaintext: 'text',
	txt: 'text',
	js: 'javascript',
	ts: 'typescript',
	py: 'python',
	sh: 'bash',
	shell: 'bash',
	zsh: 'bash',
	md: 'markdown',
	yml: 'yaml'
};

const BUNDLED_LANGS = [
	langJavascript,
	langTypescript,
	langSvelte,
	langHtml,
	langCss,
	langJson,
	langJsonc,
	langBash,
	langPython,
	langMarkdown,
	langYaml,
	langSql,
	langDiff,
	langToml
];

let highlighterPromise: Promise<HighlighterCore> | null = null;

function getFineGrainedHighlighter(): Promise<HighlighterCore> {
	if (!highlighterPromise) {
		highlighterPromise = createHighlighterCore({
			themes: [githubLight],
			langs: BUNDLED_LANGS,
			engine: createJavaScriptRegexEngine()
		});
	}
	return highlighterPromise;
}

const EMBED_SENTINEL_RE = /<!--CK_EMBED:(\d+)-->/g;

function slugifyHeading(raw: string): string {
	return raw
		.toLowerCase()
		.replace(/<[^>]+>/g, '')
		.replace(/&[a-z0-9#]+;/gi, '')
		.replace(/[^\p{L}\p{N}\s-]/gu, '')
		.trim()
		.replace(/\s+/g, '-');
}

/**
 * Safely parse a `{...}` JSX/Svelte expression literal (number, boolean, null, string/template, JSON array/object).
 * Never uses eval/Function.
 */
function parseJsxExpr(raw: string): unknown {
	const trimmed = raw.trim();
	if (trimmed === 'true') return true;
	if (trimmed === 'false') return false;
	if (trimmed === 'null') return null;
	if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
	// Quoted or backtick string literal
	if (
		(trimmed.startsWith("'") && trimmed.endsWith("'")) ||
		(trimmed.startsWith('"') && trimmed.endsWith('"')) ||
		(trimmed.startsWith('`') && trimmed.endsWith('`'))
	) {
		return trimmed.slice(1, -1);
	}
	try {
		return JSON.parse(trimmed);
	} catch {
		// Allow simple JS object/array literals with single quotes
		try {
			const normalized = trimmed.replace(/'([^'\\]*)'/g, '"$1"');
			return JSON.parse(normalized);
		} catch {
			return trimmed;
		}
	}
}

/**
 * Parse MDX/Svelte-style component attributes and fence metadata:
 *   `src="/data/oil.json" height={320} collapsed title='Oil'`
 */
function parseComponentProps(raw: string): Record<string, unknown> {
	const props: Record<string, unknown> = {};
	let i = 0;
	const len = raw.length;

	while (i < len) {
		while (i < len && /\s/.test(raw[i])) i++;
		if (i >= len) break;

		const keyStart = i;
		while (i < len && /[a-zA-Z0-9_-]/.test(raw[i])) i++;
		const key = raw.slice(keyStart, i);
		if (!key) {
			i++;
			continue;
		}

		while (i < len && /\s/.test(raw[i])) i++;
		if (raw[i] !== '=') {
			props[key] = true;
			continue;
		}
		i++; // skip '='
		while (i < len && /\s/.test(raw[i])) i++;

		const ch = raw[i];
		if (ch === '"' || ch === "'") {
			const quote = ch;
			i++;
			let val = '';
			while (i < len && raw[i] !== quote) {
				if (raw[i] === '\\' && i + 1 < len) {
					val += raw[i + 1];
					i += 2;
				} else {
					val += raw[i++];
				}
			}
			i++; // skip closing quote
			props[key] = val;
		} else if (ch === '{') {
			i++;
			let depth = 1;
			let inQuote: string | null = null;
			const exprStart = i;
			while (i < len && depth > 0) {
				const c = raw[i];
				if (inQuote) {
					if (c === '\\' && i + 1 < len) {
						i += 2;
						continue;
					}
					if (c === inQuote) inQuote = null;
				} else if (c === '"' || c === "'" || c === '`') {
					inQuote = c;
				} else if (c === '{') {
					depth++;
				} else if (c === '}') {
					depth--;
				}
				i++;
			}
			const expr = raw.slice(exprStart, i - 1);
			props[key] = parseJsxExpr(expr);
		} else {
			const valStart = i;
			while (i < len && !/\s/.test(raw[i])) i++;
			props[key] = parseJsxExpr(raw.slice(valStart, i));
		}
	}

	return props;
}

function parseYouTubeStart(raw: string | null): number {
	if (!raw) return 0;
	if (/^\d+$/.test(raw)) return Number(raw);
	const m = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
	if (!m) return 0;
	return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

function parseYouTubeUrl(rawUrl: string): { id: string; start: number } | null {
	try {
		const u = new URL(rawUrl.trim());
		const host = u.hostname.replace(/^www\./, '').toLowerCase();
		let id = '';
		if (host === 'youtu.be') {
			id = u.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
		} else if (host === 'youtube.com' || host === 'm.youtube.com') {
			if (u.pathname === '/watch') {
				id = u.searchParams.get('v') ?? '';
			} else if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) {
				id = u.pathname.split('/')[2] ?? '';
			}
		}
		if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
		const start = parseYouTubeStart(u.searchParams.get('t') ?? u.searchParams.get('start'));
		return { id, start };
	} catch {
		return null;
	}
}

/**
 * Scan a standalone PascalCase JSX tag starting at `startIdx` (`<Name ... />` or `<Name ...>...</Name>`),
 * balancing nested `{...}` expressions and quoted/backtick strings cleanly.
 */
function replaceStandaloneJsxTags(
	chunk: string,
	embeds: Array<{ name: string; props: Record<string, unknown> }>
): string {
	let out = '';
	let pos = 0;
	const len = chunk.length;

	while (pos < len) {
		const lineEnd = chunk.indexOf('\n', pos);
		const nextLine = lineEnd === -1 ? len : lineEnd + 1;
		const line = chunk.slice(pos, lineEnd === -1 ? len : lineEnd);
		const openMatch = line.match(/^[ \t]*<([A-Z][A-Za-z0-9]*)(?=[\s/>])/);

		if (!openMatch) {
			out += chunk.slice(pos, nextLine);
			pos = nextLine;
			continue;
		}

		const name = openMatch[1];
		let i = pos + openMatch[0].length;
		let braceDepth = 0;
		let quote: string | null = null;
		let foundClose = -1;
		let selfClosing = false;

		while (i < len) {
			const c = chunk[i];
			if (quote) {
				if (c === '\\' && i + 1 < len) {
					i += 2;
					continue;
				}
				if (c === quote) quote = null;
				i++;
				continue;
			}
			if (c === '"' || c === "'" || c === '`') {
				quote = c;
				i++;
				continue;
			}
			if (c === '{') {
				braceDepth++;
				i++;
				continue;
			}
			if (c === '}' && braceDepth > 0) {
				braceDepth--;
				i++;
				continue;
			}
			if (braceDepth === 0) {
				if (c === '/' && chunk[i + 1] === '>') {
					selfClosing = true;
					foundClose = i + 2;
					break;
				}
				if (c === '>') {
					foundClose = i + 1;
					break;
				}
			}
			i++;
		}

		if (foundClose === -1) {
			out += chunk.slice(pos, nextLine);
			pos = nextLine;
			continue;
		}

		const rawAttrs = chunk.slice(pos + openMatch[0].length, selfClosing ? foundClose - 2 : foundClose - 1);

		if (selfClosing) {
			const restEnd = chunk.indexOf('\n', foundClose);
			const tail = chunk.slice(foundClose, restEnd === -1 ? len : restEnd);
			if (/^[ \t]*\r?$/.test(tail)) {
				const idx = embeds.length;
				embeds.push({ name, props: parseComponentProps(rawAttrs) });
				out += `\n\n<!--CK_EMBED:${idx}-->\n\n`;
				pos = restEnd === -1 ? len : restEnd + 1;
				continue;
			}
		} else {
			const closeTag = `</${name}>`;
			const closeIdx = chunk.indexOf(closeTag, foundClose);
			if (closeIdx !== -1) {
				const afterClose = closeIdx + closeTag.length;
				const restEnd = chunk.indexOf('\n', afterClose);
				const tail = chunk.slice(afterClose, restEnd === -1 ? len : restEnd);
				if (/^[ \t]*\r?$/.test(tail)) {
					const idx = embeds.length;
					const props = parseComponentProps(rawAttrs);
					const content = chunk.slice(foundClose, closeIdx).trim();
					if (content) props.content = content;
					embeds.push({ name, props });
					out += `\n\n<!--CK_EMBED:${idx}-->\n\n`;
					pos = restEnd === -1 ? len : restEnd + 1;
					continue;
				}
			}
		}

		out += chunk.slice(pos, nextLine);
		pos = nextLine;
	}

	return out;
}

/**
 * Extract runnable code fences (```` ```js run ````), standalone PascalCase MDX/MDsveX
 * component tags (`<Chart src="..." height={280} />`), and standalone bare YouTube URLs
 * BEFORE Sätteri compiles markdown, leaving code fences (3+ backticks or `~~~`) untouched.
 */
function extractEmbeds(
	markdown: string,
	runnableCodeBlocks: boolean,
	jsxComponents: boolean,
	autoYouTubeEmbeds: boolean,
	autoTweetEmbeds: boolean
): {
	markdown: string;
	embeds: Array<{ name: string; props: Record<string, unknown> }>;
} {
	const embeds: Array<{ name: string; props: Record<string, unknown> }> = [];
	const fenceRe = /^(`{3,}|~{3,})([^\n]*)\r?\n([\s\S]*?)^\1[ \t]*$/gm;

	let out = '';
	let lastIndex = 0;

	const processProse = (chunk: string): string => {
		let replaced = jsxComponents ? replaceStandaloneJsxTags(chunk, embeds) : chunk;

		if (autoYouTubeEmbeds) {
			const bareYtRe =
				/^[ \t]*(https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?[^\s]+|shorts\/[A-Za-z0-9_-]{11}[^\s]*)|youtu\.be\/[A-Za-z0-9_-]{11}[^\s]*))[ \t]*$/gm;
			replaced = replaced.replace(bareYtRe, (full, rawUrl: string) => {
				const yt = parseYouTubeUrl(rawUrl);
				if (!yt) return full;
				const idx = embeds.length;
				embeds.push({
					name: 'YouTube',
					props: yt.start > 0 ? { id: yt.id, start: yt.start } : { id: yt.id }
				});
				return `\n\n<!--CK_EMBED:${idx}-->\n\n`;
			});
		}

		if (autoTweetEmbeds) {
			const bareTweetRe =
				/^[ \t]*(https?:\/\/(?:(?:www\.|mobile\.)?(?:x\.com|twitter\.com))\/[A-Za-z0-9_]+\/status\/\d+(?:\?[^\s]*)?)[ \t]*$/gm;
			replaced = replaced.replace(bareTweetRe, (_full, rawUrl: string) => {
				const idx = embeds.length;
				embeds.push({
					name: 'Tweet',
					props: { url: rawUrl.trim() }
				});
				return `\n\n<!--CK_EMBED:${idx}-->\n\n`;
			});
		}

		return replaced;
	};

	for (const match of markdown.matchAll(fenceRe)) {
		const idx = match.index ?? 0;
		out += processProse(markdown.slice(lastIndex, idx));

		const fence = match[1] ?? '```';
		const info = (match[2] ?? '').trim();
		const code = match[3] ?? '';
		const runMatch =
			runnableCodeBlocks && fence === '```'
				? info.match(/^(js|javascript|ts|typescript)\s+(?:run|live)(?:\s+(.*))?$/)
				: null;

		if (runMatch) {
			const embedIdx = embeds.length;
			const parsed = parseComponentProps(runMatch[2] ?? '');
			embeds.push({
				name: 'CodeRunner',
				props: {
					code: code.trimEnd(),
					lang: runMatch[1],
					collapsed: false,
					...parsed
				}
			});
			out += `\n\n<!--CK_EMBED:${embedIdx}-->\n\n`;
		} else {
			out += match[0];
		}

		lastIndex = idx + match[0].length;
	}

	out += processProse(markdown.slice(lastIndex));
	return { markdown: out, embeds };
}

function splitSegments(
	html: string,
	embeds: Array<{ name: string; props: Record<string, unknown> }>
): MarkdownSegment[] {
	if (!embeds.length) return [{ type: 'html', html }];

	const segments: MarkdownSegment[] = [];
	let lastIndex = 0;

	const wrappedSentinelRe = /(?:<p>)?<!--CK_EMBED:(\d+)-->(?:<\/p>)?/g;
	for (const match of html.matchAll(wrappedSentinelRe)) {
		const idx = match.index ?? 0;
		const before = html.slice(lastIndex, idx).trim();
		if (before) segments.push({ type: 'html', html: before });
		const embed = embeds[Number(match[1])];
		if (embed) {
			segments.push({ type: 'embed', name: embed.name, props: embed.props });
		}
		lastIndex = idx + match[0].length;
	}

	const after = html.slice(lastIndex).trim();
	if (after) segments.push({ type: 'html', html: after });
	return segments;
}

const softBreaksPlugin = defineMdastPlugin({
	name: 'soft-breaks',
	text(node, ctx) {
		if (!node.value.includes('\n')) return;
		const out: Array<{ type: 'break' } | { type: 'text'; value: string }> = [];
		node.value.split('\n').forEach((part, i) => {
			if (i > 0) out.push({ type: 'break' });
			if (part) out.push({ type: 'text', value: part });
		});
		ctx.insertAfter(node, out);
		ctx.removeNode(node);
	}
});

// :::ai container directive — full markdown with AI badge via .ai-block.
// Preserve accidental text/leaf directives like "10:30" as literal text.
const aiDirectivePlugin = defineMdastPlugin({
	name: 'ai-directive',
	containerDirective(node, ctx) {
		if (node.name !== 'ai') return;
		ctx.setProperty(node, 'data', { hName: 'div', hProperties: { className: 'ai-block' } });
	},
	textDirective(node, ctx) {
		const inner = ctx.textContent(node);
		ctx.replaceNode(node, {
			type: 'text',
			value: `:${node.name}${inner ? `[${inner}]` : ''}`
		});
	},
	leafDirective(node, ctx) {
		const inner = ctx.textContent(node);
		ctx.replaceNode(node, {
			type: 'text',
			value: `::${node.name}${inner ? `[${inner}]` : ''}`
		});
	}
});

function addHeadingIds(html: string): { html: string; headings: Heading[] } {
	const headings: Heading[] = [];
	const seen = new Map<string, number>();

	const updated = html.replace(
		/<h([1-6])([^>]*)>([\s\S]*?)<\/h\1>/g,
		(full, depthStr: string, attrs: string, inner: string) => {
			if (/\bid=/.test(attrs)) return full;
			const depth = Number(depthStr);
			const text = decodeHtmlEntities(inner.replace(/<[^>]+>/g, '').trim());
			const base = slugifyHeading(text) || 'section';
			const count = seen.get(base) ?? 0;
			seen.set(base, count + 1);
			const slug = count === 0 ? base : `${base}-${count}`;
			headings.push({ depth, slug, text });
			return `<h${depth}${attrs} id="${slug}">${inner}<a class="heading-anchor" href="#${slug}" aria-label="Link to ${text.replace(/"/g, '&quot;')}">#</a></h${depth}>`;
		}
	);
	return { html: updated, headings };
}

/**
 * Create a build-time / prerender-only Markdown renderer powered by Sätteri + Shiki.
 * Note: Sätteri uses a native NAPI binary — import this only from prerendered routes or build scripts.
 */
export function createMarkdownRenderer(options: MarkdownRendererOptions = {}) {
	const useSoftBreaks = options.softBreaks ?? true;
	const useAiBlocks = options.aiBlocks ?? true;
	const theme = options.theme ?? 'github-light';
	const runnableCodeBlocks = options.runnableCodeBlocks ?? true;
	const jsxComponents = options.jsxComponents ?? true;
	const autoYouTubeEmbeds = options.autoYouTubeEmbeds ?? true;
	const autoTweetEmbeds = options.autoTweetEmbeds ?? true;
	const langAlias = { ...DEFAULT_LANG_ALIAS, ...options.langAlias };

	const mdastPlugins = [
		...(useSoftBreaks ? [softBreaksPlugin] : []),
		...(useAiBlocks ? [aiDirectivePlugin] : [])
	];

	async function highlightCodeBlocks(html: string): Promise<string> {
		const codeFenceRe = /<pre><code(?: class="language-([^"]+)")?>([\s\S]*?)<\/code><\/pre>/g;
		if (!codeFenceRe.test(html)) return html;
		codeFenceRe.lastIndex = 0;

		const highlighter = await getFineGrainedHighlighter();
		const loaded = new Set(highlighter.getLoadedLanguages());

		let out = '';
		let lastIndex = 0;
		for (const match of html.matchAll(codeFenceRe)) {
			const index = match.index ?? 0;
			out += html.slice(lastIndex, index);
			const rawLang = (match[1] ?? 'text').toLowerCase();
			const code = decodeHtmlEntities(match[2]).replace(/\n$/, '');
			const mappedLang = langAlias[rawLang] ?? rawLang;
			const langToUse = loaded.has(mappedLang) ? mappedLang : 'text';

			const rendered = highlighter.codeToHtml(code, {
				lang: langToUse,
				theme,
				transformers: [
					{
						pre(node) {
							node.properties['data-language'] = rawLang;
						}
					}
				]
			});
			out += rendered;
			lastIndex = index + match[0].length;
		}
		out += html.slice(lastIndex);
		return out;
	}

	return async function render(bodyMarkdown: string): Promise<RenderedMarkdown> {
		const { markdown: preprocessed, embeds } = extractEmbeds(
			bodyMarkdown,
			runnableCodeBlocks,
			jsxComponents,
			autoYouTubeEmbeds,
			autoTweetEmbeds
		);

		const result = markdownToHtml(preprocessed, {
			features: {
				directive: useAiBlocks,
				gfm: true,
				frontmatter: true
			},
			mdastPlugins
		});

		const highlighted = await highlightCodeBlocks(result.html);
		const { html, headings } = addHeadingIds(highlighted);
		const segments = splitSegments(html, embeds);
		const cleanHtml = embeds.length ? html.replace(EMBED_SENTINEL_RE, '') : html;

		return { html: cleanHtml, headings, segments };
	};
}
