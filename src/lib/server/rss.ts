import type { ContentEntry } from './content.ts';
import { renderMarkdown } from './markdown.ts';
import type { ToolManifestEntry } from '#lib/tools.ts';

const SITE = 'https://khalido.org';

function escapeXml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

function escapeCdata(html: string): string {
	return html.replace(/]]>/g, ']]]]><![CDATA[>');
}

function absolutizeUrls(html: string): string {
	return html.replace(/\b(href|src)="\/(?!\/)/g, `$1="${SITE}/`);
}

function hostnameLabel(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}

interface RssRecord {
	title: string;
	link: string;
	date: string;
	tags: string[];
	html: string;
}

const renderedHtmlCache = new Map<string, Promise<string>>();

function renderCachedHtml(entry: ContentEntry): Promise<string> {
	const key = entry.sourcePath || entry.url;
	let promise = renderedHtmlCache.get(key);
	if (!promise) {
		promise = renderMarkdown(entry.bodyMarkdown).then((r) => absolutizeUrls(r.html));
		renderedHtmlCache.set(key, promise);
	}
	return promise;
}

export async function buildRssXml(
	title: string,
	description: string,
	selfPath: string,
	entries: ContentEntry[],
	tools: ToolManifestEntry[] = []
): Promise<string> {
	const entryRecords: RssRecord[] = await Promise.all(
		entries.map(async (e) => {
			let bodyHtml = '';
			if (e.bodyMarkdown) {
				bodyHtml = await renderCachedHtml(e);
			} else if (e.excerpt) {
				bodyHtml = `<p>${escapeXml(e.excerpt)}</p>`;
			}

			if (e.link && !bodyHtml.includes(e.link)) {
				const host = escapeXml(hostnameLabel(e.link));
				bodyHtml = `<p><a href="${escapeXml(e.link)}">${host} ↗</a></p>\n${bodyHtml}`;
			}

			return {
				title: e.title,
				link: `${SITE}${e.url}`,
				date: e.date,
				tags: e.tags,
				html: bodyHtml.trim()
			};
		})
	);

	const toolRecords: RssRecord[] = tools.map((t) => ({
		title: `${t.name} (tool)`,
		link: `${SITE}/tools/${t.slug}`,
		date: t.date,
		tags: t.tags,
		html: `<p>${escapeXml(t.desc)}</p><p><a href="${SITE}/tools/${t.slug}">Open tool →</a></p>`
	}));

	const allRecords = [...entryRecords, ...toolRecords].sort(
		(a, b) => b.date.localeCompare(a.date) || a.link.localeCompare(b.link)
	);

	const items = allRecords
		.map((r) => {
			const pubDate = r.date ? new Date(r.date + 'T00:00:00Z').toUTCString() : '';
			const cats = r.tags.map((t) => `<category>${escapeXml(t)}</category>`).join('');
			return [
				'    <item>',
				`      <title>${escapeXml(r.title)}</title>`,
				`      <link>${escapeXml(r.link)}</link>`,
				`      <guid isPermaLink="true">${escapeXml(r.link)}</guid>`,
				pubDate ? `      <pubDate>${pubDate}</pubDate>` : '',
				r.html ? `      <description><![CDATA[${escapeCdata(r.html)}]]></description>` : '',
				cats ? `      ${cats}` : '',
				'    </item>'
			]
				.filter(Boolean)
				.join('\n');
		})
		.join('\n');

	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
		'  <channel>',
		`    <title>${escapeXml(title)}</title>`,
		`    <link>${SITE}</link>`,
		`    <description>${escapeXml(description)}</description>`,
		`    <atom:link href="${SITE}${selfPath}" rel="self" type="application/rss+xml" />`,
		items,
		'  </channel>',
		'</rss>',
		''
	].join('\n');
}
