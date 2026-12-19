import { getAllTags } from '#lib/server/content.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = () => {
	return { tags: getAllTags() };
};
