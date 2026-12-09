import { getDrawerEntries, type Drawer } from '#lib/server/content.ts';
import { TOOLS } from '#lib/tools.ts';
import type { RequestHandler } from './$types';

export const prerender = true;

const SITE = 'https://khalido.org';

const DRAWER_TITLES: Record<Drawer, string> = {
	posts: 'Posts',
	notes: 'Notes & Links',
	books: 'Books',
	recipes: 'Recipes'
};

export const GET: RequestHandler = () => {
	const lines: string[] = [
		'# khalido.org',
		'',
		"> Khalid's personal blog — posts, notes, book reviews, recipes, data stories, and interactive browser tools. Written by hand.",
		'',
		'Every markdown entry has a clean `.md` twin at `<url>.md` (e.g. `/posts/uv-python.md`, `/recipes/aloo-keema.md`).',
		''
	];

	for (const drawer of ['posts', 'notes', 'books', 'recipes'] as Drawer[]) {
		const list = getDrawerEntries(drawer);
		if (!list.length) continue;
		lines.push(`## ${DRAWER_TITLES[drawer]}`, '');
		for (const item of list) {
			const href = item.mdUrl ? `${SITE}${item.mdUrl}` : `${SITE}${item.url}`;
			const tags = item.tags.length ? ` (${item.tags.join(', ')})` : '';
			const date = item.updated || item.date;
			lines.push(`- [${item.title}](${href}): ${date} — ${item.excerpt}${tags}`);
		}
		lines.push('');
	}

	lines.push('## Data Stories', '');
	lines.push(
		`- [Oil Prices](${SITE}/data/oil): Brent crude oil prices adjusted for inflation + 30-day candlestick (HTML only — interactive charts)`
	);
	lines.push('');

	lines.push('## Tools', '');
	for (const tool of TOOLS.filter((t) => !t.test)) {
		lines.push(`- [${tool.name}](${SITE}/tools/${tool.slug}): ${tool.desc}`);
	}
	lines.push('');

	return new Response(lines.join('\n'), {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' }
	});
};
