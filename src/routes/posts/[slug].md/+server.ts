import { formatMarkdownTwin, getDrawerEntries } from '#lib/server/content.ts';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getDrawerEntries('posts', { includeUnlisted: true })
		.filter((p) => !p.isInteractiveRoute)
		.map((p) => ({ slug: p.slug }));
};

export const GET: RequestHandler = ({ params }) => {
	const post = getDrawerEntries('posts', { includeUnlisted: true }).find(
		(p) => p.slug === params.slug && !p.isInteractiveRoute
	);
	if (!post) return new Response('Not found', { status: 404 });
	return new Response(formatMarkdownTwin(post), {
		headers: { 'Content-Type': 'text/markdown; charset=utf-8' }
	});
};
