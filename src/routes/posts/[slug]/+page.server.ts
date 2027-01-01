import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { getDrawerEntries } from '#lib/server/content.ts';
import { getRenderedEntry } from '#lib/server/render.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getDrawerEntries('posts', { includeUnlisted: true })
		.filter((p) => !p.isInteractiveRoute)
		.map((p) => ({ slug: p.slug }));
};

export const load: PageServerLoad = async ({ params }) => {
	const post = await getRenderedEntry('posts', params.slug, { includeDrafts: dev });
	if (!post) error(404, 'Post not found');
	return { post };
};
