import { defineMdastPlugin, markdownToHtml } from 'satteri';
import { getSingletonHighlighter } from 'shiki';
import { parse as parseYaml } from 'yaml';

export interface Heading {
	depth: number;
	slug: string;
	text: string;
}

export interface RenderedMarkdown {
	html: string;
	frontmatter: Record<string, unknown>;
	headings: Heading[];
}

// Render single newlines as <br> (Obsidian/GitHub style), matching Astro config.
const softBreaks = defineMdastPlugin({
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
// Turn text/leaf directives back into literal text so prose like "10:30" survives.
const aiDirective = defineMdastPlugin({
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

const LANG_ALIAS: Record<string, string> = {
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

async function highlightCodeBlocks(html: string): Promise<string> {
	const codeFenceRe = /<pre><code(?: class="language-([^"]+)")?>([\s\S]*?)<\/code><\/pre>/g;
	if (!codeFenceRe.test(html)) return html;
	codeFenceRe.lastIndex = 0;

	const highlighter = await getSingletonHighlighter({
		themes: ['github-light'],
		langs: PRELOADED_LANGS
	});

	let out = '';
	let lastIndex = 0;
	for (const match of html.matchAll(codeFenceRe)) {
		const index = match.index ?? 0;
		out += html.slice(lastIndex, index);
		const rawLang = (match[1] ?? 'plaintext').toLowerCase();
		const code = decodeHtmlEntities(match[2]).replace(/\n$/, '');
		const mappedLang = LANG_ALIAS[rawLang] ?? rawLang;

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
			theme: 'github-light',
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
 * Compile Markdown to HTML using Sätteri + Shiki.
 * Build-time / prerender-only (Sätteri uses a native NAPI binding and must not run in Cloudflare Workers).
 */
export async function renderMarkdown(source: string): Promise<RenderedMarkdown> {
	const result = markdownToHtml(source, {
		features: {
			directive: true,
			gfm: true,
			frontmatter: true
		},
		mdastPlugins: [softBreaks, aiDirective]
	});

	const frontmatter =
		result.frontmatter?.kind === 'yaml'
			? ((parseYaml(result.frontmatter.value) as Record<string, unknown> | null) ?? {})
			: {};

	const highlighted = await highlightCodeBlocks(result.html);
	const { html, headings } = addHeadingIds(highlighted);

	return { html, frontmatter, headings };
}
