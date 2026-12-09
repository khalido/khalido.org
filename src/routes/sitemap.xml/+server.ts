import { getAllEntries } from '#lib/server/content.ts';
import { TOOLS } from '#lib/tools.ts';
import type { RequestHandler } from './$types';

export const prerender = true;

const SITE = 'https://khalido.org';

export const GET: RequestHandler = () => {
	const urls = [
		'/',
		'/posts',
		'/notes',
		'/books',
		'/recipes',
		'/tools',
		'/tags',
		'/about',
		'/data/oil',
		...getAllEntries().map((e) => e.url),
		...TOOLS.filter((t) => !t.test).map((t) => `/tools/${t.slug}`)
	];

	const body = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`),
		'</urlset>',
		''
	].join('\n');

	return new Response(body, {
		headers: { 'Content-Type': 'application/xml; charset=utf-8' }
	});
};
