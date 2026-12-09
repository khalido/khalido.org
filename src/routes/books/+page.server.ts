import { getDrawerEntries } from '#lib/server/content.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

export const load: PageServerLoad = () => {
	const books = getDrawerEntries('books').map((b) => ({
		slug: b.slug,
		title: b.title,
		date: b.date,
		url: b.url,
		bookAuthor: b.bookAuthor,
		rating: b.rating,
		excerpt: b.excerpt,
		tags: b.tags.filter((t) => t !== 'books')
	}));
	return { books };
};
