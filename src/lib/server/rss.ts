import type { ContentEntry } from './content.ts';

const SITE = 'https://khalido.org';

function escapeXml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

export function buildRssXml(
	title: string,
	description: string,
	selfPath: string,
	entries: ContentEntry[]
): string {
	const items = entries
		.map((e) => {
			const link = `${SITE}${e.url}`;
			const pubDate = e.date ? new Date(e.date + 'T00:00:00Z').toUTCString() : '';
			const cats = e.tags.map((t) => `<category>${escapeXml(t)}</category>`).join('');
			return [
				'    <item>',
				`      <title>${escapeXml(e.title)}</title>`,
				`      <link>${escapeXml(link)}</link>`,
				`      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
				pubDate ? `      <pubDate>${pubDate}</pubDate>` : '',
				e.excerpt ? `      <description>${escapeXml(e.excerpt)}</description>` : '',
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
