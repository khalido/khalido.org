import { getAllEntries } from '#lib/server/content.ts';
import { buildRssXml } from '#lib/server/rss.ts';
import type { RequestHandler } from './$types';

export const prerender = true;

export const GET: RequestHandler = () => {
	const xml = buildRssXml(
		'khalido.org',
		"Khalid's personal blog — posts, notes, books, recipes, and tools.",
		'/rss.xml',
		getAllEntries()
	);
	return new Response(xml, {
		headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' }
	});
};
