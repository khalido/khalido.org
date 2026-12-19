import { formatMarkdownTwin, getDrawerEntries } from '#lib/server/content.ts';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getDrawerEntries('recipes', { includeUnlisted: true }).map((e) => ({ slug: e.slug }));
};

export const GET: RequestHandler = ({ params }) => {
	const entry = getDrawerEntries('recipes', { includeUnlisted: true }).find((e) => e.slug === params.slug);
	if (!entry) return new Response('Not found', { status: 404 });
	return new Response(formatMarkdownTwin(entry), {
		headers: { 'Content-Type': 'text/markdown; charset=utf-8' }
	});
};
