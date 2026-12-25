import { error } from '@sveltejs/kit';
import { getAllEntries, getAllTags } from '#lib/server/content.ts';
import { buildRssXml } from '#lib/server/rss.ts';
import { PUBLIC_TOOLS } from '#lib/tools.ts';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getAllTags().map(({ tag }) => ({ tag }));
};

export const GET: RequestHandler = async ({ params }) => {
	const tag = params.tag;
	const matchingEntries = getAllEntries().filter((e) => e.tags.includes(tag));
	const matchingTools = PUBLIC_TOOLS.filter((t) => t.tags.includes(tag));

	if (matchingEntries.length === 0 && matchingTools.length === 0) {
		error(404, `No items tagged "${tag}"`);
	}

	const xml = await buildRssXml(
		`${tag} — khalido.org`,
		`Items tagged "${tag}" on khalido.org.`,
		`/tags/${tag}/rss.xml`,
		matchingEntries,
		matchingTools
	);
	return new Response(xml, {
		headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' }
	});
};
