import { getDrawerEntries } from '#lib/server/content.ts';
import { buildRssXml } from '#lib/server/rss.ts';
import type { RequestHandler } from './$types';

export const prerender = true;

export const GET: RequestHandler = async () => {
	const xml = await buildRssXml(
		'khalido.org — Posts',
		"Khalid's longer posts and technical writeups.",
		'/rss/posts.xml',
		getDrawerEntries('posts')
	);
	return new Response(xml, {
		headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' }
	});
};
