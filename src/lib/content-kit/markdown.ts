import { defineMdastPlugin, markdownToHtml } from 'satteri';
import { getSingletonHighlighter } from 'shiki';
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
	 * into `{ type: 'embed', name: 'coderunner', props }` segments. Default: true
	 */
	runnableCodeBlocks?: boolean;
}

const DEFAULT_LANG_ALIAS: Record<string, string> = {
	ai: 'plaintext',
	gitignore: 'plaintext',
	py: 'python',
	sh: 'bash',
	yml: 'yaml'
};

const PRELOADED_LANGS = [
	'plaintext',
	'javascript',
	'typescript',
	'svelte',
	'html',
	'css',
	'json',
	'jsonc',
	'bash',
	'python',
	'markdown',
	'yaml',
	'sql',
	'diff'
];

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

function decodeHtmlEntities(s: string): string {
	return s
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&#x27;/g, "'");
}

/**
 * Parse lightweight key=value or boolean flag attributes on fences / directives:
 * e.g. `title="Oil Demo" collapsed height=320`
 */
function parseInlineProps(raw: string): Record<string, unknown> {
	const props: Record<string, unknown> = {};
	if (!raw.trim()) return props;
	const tokenRe = /([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s}]+)))?/g;
	for (const match of raw.matchAll(tokenRe)) {
		const key = match[1];
		const val = match[2] ?? match[3] ?? match[4];
		if (val === undefined) {
			props[key] = true;
		} else if (val === 'true') {
			props[key] = true;
		} else if (val === 'false') {
			props[key] = false;
		} else if (/^-?\d+(\.\d+)?$/.test(val)) {
			props[key] = Number(val);
		} else {
			props[key] = val;
		}
	}
	return props;
}

/**
 * Extract runnable code fences (```js run ...```) and leaf embed directives (`::embed[name]{...}`)
 * before Sätteri compiles markdown, replacing them with stable HTML comment sentinels.
 */
function extractEmbeds(
	markdown: string,
	runnableCodeBlocks: boolean
): {
	markdown: string;
	embeds: Array<{ name: string; props: Record<string, unknown> }>;
} {
	const embeds: Array<{ name: string; props: Record<string, unknown> }> = [];
	let out = markdown;

	if (runnableCodeBlocks) {
		// Match fenced JS/TS blocks whose info string contains `run` or `live`, e.g. ```js run title="Demo"
		const runnableRe =
			/^```(js|javascript|ts|typescript)\s+(?:run|live)(?:[ \t]+([^\n]*))?\r?\n([\s\S]*?)^```[ \t]*$/gm;
		out = out.replace(runnableRe, (_full, lang: string, meta = '', code: string) => {
			const idx = embeds.length;
			const parsed = parseInlineProps(meta);
			embeds.push({
				name: 'coderunner',
				props: {
					code: code.trimEnd(),
					lang,
					collapsed: false,
					...parsed
				}
			});
			return `\n\n<!--CK_EMBED:${idx}-->\n\n`;
		});
	}

	// Match standalone component embeds: `::embed[oil-chart]{height=320}` or `::component[name]`
	const embedDirectiveRe = /^::(?:embed|component)\[([a-zA-Z0-9_-]+)\](?:\{([^}]*)\})?[ \t]*$/gm;
	out = out.replace(embedDirectiveRe, (_full, name: string, rawAttrs = '') => {
		const idx = embeds.length;
		embeds.push({
			name,
			props: parseInlineProps(rawAttrs)
		});
		return `\n\n<!--CK_EMBED:${idx}-->\n\n`;
	});

	return { markdown: out, embeds };
}

function splitSegments(
	html: string,
	embeds: Array<{ name: string; props: Record<string, unknown> }>
): MarkdownSegment[] {
	if (!embeds.length) return [{ type: 'html', html }];

	const segments: MarkdownSegment[] = [];
	let lastIndex = 0;

	// Sätteri may wrap comment sentinels in <p>...</p>; strip that wrapper when splitting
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
	const langAlias = { ...DEFAULT_LANG_ALIAS, ...options.langAlias };

	const mdastPlugins = [
		...(useSoftBreaks ? [softBreaksPlugin] : []),
		...(useAiBlocks ? [aiDirectivePlugin] : [])
	];

	async function highlightCodeBlocks(html: string): Promise<string> {
		const codeFenceRe = /<pre><code(?: class="language-([^"]+)")?>([\s\S]*?)<\/code><\/pre>/g;
		if (!codeFenceRe.test(html)) return html;
		codeFenceRe.lastIndex = 0;

		const highlighter = await getSingletonHighlighter({
			themes: [theme],
			langs: PRELOADED_LANGS
		});

		let out = '';
		let lastIndex = 0;
		for (const match of html.matchAll(codeFenceRe)) {
			const index = match.index ?? 0;
			out += html.slice(lastIndex, index);
			const rawLang = (match[1] ?? 'plaintext').toLowerCase();
			const code = decodeHtmlEntities(match[2]).replace(/\n$/, '');
			const mappedLang = langAlias[rawLang] ?? rawLang;

			let langToUse = 'plaintext';
			if (highlighter.getLoadedLanguages().includes(mappedLang)) {
				langToUse = mappedLang;
			} else {
				try {
					await highlighter.loadLanguage(mappedLang as never);
					langToUse = mappedLang;
				} catch {
					langToUse = 'plaintext';
				}
			}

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
		const { markdown: preprocessed, embeds } = extractEmbeds(bodyMarkdown, runnableCodeBlocks);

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
		// Strip raw embed comments from flat html fallback
		const cleanHtml = embeds.length ? html.replace(EMBED_SENTINEL_RE, '') : html;

		return { html: cleanHtml, headings, segments };
	};
}
