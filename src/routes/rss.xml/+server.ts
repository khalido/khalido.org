import { getAllEntries } from '#lib/server/content.ts';
import { buildRssXml } from '#lib/server/rss.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { RequestHandler } from './$types';

export const prerender = true;

export const GET: RequestHandler = async () => {
	const xml = await buildRssXml(
		'khalido.org',
		"Khalid's personal blog — posts, notes, books, recipes, and browser tools.",
		'/rss.xml',
		getAllEntries(),
		PUBLIC_TOOLS
	);
	return new Response(xml, {
		headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' }
	});
};
