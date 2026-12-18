import { getAllEntries, getAllTags } from '#lib/server/content.ts';
import { TOOLS } from '#lib/tools.ts';
import type { SearchDoc, SearchIndexPayload } from '#lib/search.ts';
import type { RequestHandler } from './$types';

export const prerender = true;

function stripMarkdownToText(md: string): string {
	return md
		.replace(/^:::ai\s*$/gm, '')
		.replace(/^:::\s*$/gm, '')
		.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code: string) =>
			code.length > 400 ? code.slice(0, 400) : code
		)
		.replace(/<[A-Z][A-Za-z0-9]*\b[^>]*\/>/g, ' ')
		.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
		.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
		.replace(/\[\^[^\]]+\]/g, '')
		.replace(/`([^`]+)`/g, '$1')
		.replace(/[#>*_~|]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 12000);
}

export const GET: RequestHandler = () => {
	const entries = getAllEntries();

	const docs: SearchDoc[] = [
		...entries.map((e) => ({
			id: `${e.drawer}:${e.slug}`,
			drawer: e.drawer as SearchDoc['drawer'],
			kind: e.kind,
			title: e.title,
			url: e.url,
			date: e.date,
			tags: e.tags,
			excerpt: e.excerpt,
			bookAuthor: e.bookAuthor,
			rating: e.rating,
			body: stripMarkdownToText(e.bodyMarkdown || e.excerpt || '')
		})),
		...TOOLS.filter((t) => !t.test).map((t) => ({
			id: `tools:${t.slug}`,
			drawer: 'tools' as const,
			kind: 'tool',
			title: t.name,
			url: `/tools/${t.slug}`,
			date: t.date,
			tags: t.tags,
			excerpt: t.desc,
			body: `${t.name} ${t.desc} ${t.tags.join(' ')}`
		}))
	].sort((a, b) => b.date.localeCompare(a.date));

	const payload: SearchIndexPayload = {
		docs,
		tags: getAllTags()
	};

	return new Response(JSON.stringify(payload), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
};
