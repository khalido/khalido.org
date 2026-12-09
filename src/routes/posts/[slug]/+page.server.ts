import { error } from '@sveltejs/kit';
import { getAllPosts, getRenderedPost } from '#lib/server/content.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return getAllPosts().map((p) => ({ slug: p.slug }));
};

export const load: PageServerLoad = async ({ params }) => {
	const post = await getRenderedPost(params.slug);
	if (!post) error(404, 'Post not found');
	return { post };
};
