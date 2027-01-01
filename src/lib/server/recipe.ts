import { splitLeadingQuantity, type QuantityRange } from '#lib/recipe-scale.ts';
import { decodeHtmlEntities, SITE_URL } from '#lib/text-utils.ts';
import type { RenderedContent } from './render.ts';

export interface ParsedIngredientItem {
	id: string;
	quantity: QuantityRange | null;
	/** Rendered inline HTML after the leading quantity (preserves links, footnotes, nested sub-bullets). */
	htmlRest: string;
	/** Full plain text at 1x for Schema.org recipeIngredient. */
	plainText: string;
}

export interface ParsedIngredientGroup {
	id: string;
	title: string;
	level: 2 | 3;
	introHtml: string;
	items: ParsedIngredientItem[];
}

export interface ParsedStepItem {
	id: string;
	sectionTitle: string;
	index: number;
	html: string;
	plainText: string;
}

export interface ParsedRecipe {
	introHtml: string;
	ingredientGroups: ParsedIngredientGroup[];
	/** Raw steps HTML (preserved for full fidelity in normal reading mode if needed). */
	stepsSections: Array<{
		id: string;
		title: string;
		level: 2 | 3;
		blocks: Array<{ type: 'step'; step: ParsedStepItem } | { type: 'html'; html: string }>;
	}>;
	/** Flattened ordered step list for Cook Mode & Schema.org HowToStep[]. */
	steps: ParsedStepItem[];
	notesHtml: string;
	footnotesHtml: string;
	canUseCookMode: boolean;
	jsonLd: string | null;
}

function hashId(prefix: string, input: string): string {
	let h = 2166136261;
	for (let i = 0; i < input.length; i++) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return `${prefix}-${(h >>> 0).toString(36)}`;
}

function stripTagsToText(html: string): string {
	return decodeHtmlEntities(
		html
			.replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, '')
			.replace(/<a[^>]*class="heading-anchor"[^>]*>[\s\S]*?<\/a>/gi, '')
			.replace(/<[^>]+>/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
	);
}

type SectionRole = 'ingredients' | 'steps' | 'notes';

function classifyH2(title: string): SectionRole {
	const t = title.toLowerCase();
	if (/\b(ingredients?|spices?|dressing|sauces?|rubs?)\b/.test(t)) return 'ingredients';
	if (/\b(steps?|directions?|method|preparation|instructions?|bhaagar|tadka|cooking)\b/.test(t)) {
		return 'steps';
	}
	return 'notes';
}

/**
 * Find top-level `<ul>`/`<ol>` blocks with balanced nesting so an `<li>` containing
 * a nested sub-list never closes the outer list prematurely.
 */
function findTopLevelLists(
	html: string
): Array<{ tag: 'ul' | 'ol'; start: number; end: number; innerHtml: string }> {
	const lists: Array<{ tag: 'ul' | 'ol'; start: number; end: number; innerHtml: string }> = [];
	const tagRe = /<\/?(ul|ol)\b[^>]*>/gi;
	let openTag: 'ul' | 'ol' | null = null;
	let depth = 0;
	let start = -1;
	let innerStart = -1;

	for (const match of html.matchAll(tagRe)) {
		const full = match[0];
		const tag = match[1].toLowerCase() as 'ul' | 'ol';
		const isClose = full.startsWith('</');
		const idx = match.index ?? 0;

		if (depth === 0) {
			if (!isClose) {
				openTag = tag;
				depth = 1;
				start = idx;
				innerStart = idx + full.length;
			}
		} else if (tag === openTag) {
			depth += isClose ? -1 : 1;
			if (depth === 0 && openTag) {
				lists.push({
					tag: openTag,
					start,
					end: idx + full.length,
					innerHtml: html.slice(innerStart, idx)
				});
				openTag = null;
			}
		}
	}

	return lists;
}

/**
 * Find top-level block elements in document order with balanced nesting so nested
 * lists/paragraphs inside `<li>` or `<blockquote>` stay attached to their parent block.
 */
function findTopLevelBlocks(
	html: string
): Array<{ tag: string; full: string; innerHtml: string }> {
	const blocks: Array<{ tag: string; full: string; innerHtml: string }> = [];
	const tagRe = /<\/?(ol|ul|p|blockquote|table|hr)\b[^>]*\/?>/gi;
	let openTag: string | null = null;
	let depth = 0;
	let start = -1;
	let innerStart = -1;

	for (const match of html.matchAll(tagRe)) {
		const full = match[0];
		const tag = match[1].toLowerCase();
		const isClose = full.startsWith('</');
		const idx = match.index ?? 0;

		if (depth === 0) {
			if (tag === 'hr') {
				blocks.push({ tag: 'hr', full, innerHtml: '' });
			} else if (!isClose) {
				openTag = tag;
				depth = 1;
				start = idx;
				innerStart = idx + full.length;
			}
		} else if (tag === openTag) {
			depth += isClose ? -1 : 1;
			if (depth === 0 && openTag) {
				blocks.push({
					tag: openTag,
					full: html.slice(start, idx + full.length),
					innerHtml: html.slice(innerStart, idx)
				});
				openTag = null;
			}
		}
	}

	return blocks;
}

/**
 * Extract top-level `<li>...</li>` contents from a `<ul>` or `<ol>` while preserving
 * any nested `<ul>`/`<ol>` inside an `<li>`.
 */
function extractTopLevelListItems(listInnerHtml: string): string[] {
	const items: string[] = [];
	const tagRe = /<\/?(li|ul|ol)\b[^>]*>/gi;
	let depth = 0;
	let itemStart = -1;

	for (const match of listInnerHtml.matchAll(tagRe)) {
		const full = match[0];
		const tag = match[1].toLowerCase();
		const isClose = full.startsWith('</');

		if (tag === 'li' && !isClose && depth === 0) {
			itemStart = (match.index ?? 0) + full.length;
			depth = 1;
		} else if (tag === 'li' && isClose && depth === 1 && itemStart !== -1) {
			items.push(listInnerHtml.slice(itemStart, match.index ?? 0).trim());
			itemStart = -1;
			depth = 0;
		} else if (tag === 'li') {
			depth += isClose ? -1 : 1;
		}
	}

	return items;
}

function unwrapListItemHtml(rawLiHtml: string): string {
	return rawLiHtml
		.replace(/^<p>([\s\S]*?)<\/p>$/i, '$1')
		.replace(/^<p>([\s\S]*?)<\/p>(\s*<(?:ul|ol)\b)/i, '$1$2')
		.trim();
}

function parseIngredientLi(rawLiHtml: string, groupTitle: string): ParsedIngredientItem {
	const unwrapped = unwrapListItemHtml(rawLiHtml);
	const plainText = stripTagsToText(unwrapped);

	// Inspect only the leading text node before the first HTML tag so URLs/footnotes are never touched
	const firstTagIdx = unwrapped.indexOf('<');
	const leadingText = firstTagIdx === -1 ? unwrapped : unwrapped.slice(0, firstTagIdx);
	const afterLeading = firstTagIdx === -1 ? '' : unwrapped.slice(firstTagIdx);

	const split = splitLeadingQuantity(leadingText);
	const id = hashId('ing', `${groupTitle.toLowerCase()}::${plainText.toLowerCase()}`);

	if (split) {
		return {
			id,
			quantity: split.quantity,
			htmlRest: split.rest + afterLeading,
			plainText
		};
	}

	return {
		id,
		quantity: null,
		htmlRest: unwrapped,
		plainText
	};
}

interface RawSection {
	level: 2 | 3;
	id: string;
	title: string;
	headingHtml: string;
	bodyHtml: string;
}

function splitHtmlSections(html: string): {
	introHtml: string;
	sections: RawSection[];
	footnotesHtml: string;
} {
	let working = html;
	let footnotesHtml = '';

	const fnMatch = working.match(/<section\s+data-footnotes[\s\S]*?<\/section>/i);
	if (fnMatch) {
		footnotesHtml = fnMatch[0];
		working = working.replace(fnMatch[0], '').trim();
	}

	const headingRe = /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi;
	const matches = [...working.matchAll(headingRe)];

	if (matches.length === 0) {
		return { introHtml: working, sections: [], footnotesHtml };
	}

	const introHtml = working.slice(0, matches[0].index ?? 0).trim();
	const sections: RawSection[] = [];

	for (let i = 0; i < matches.length; i++) {
		const m = matches[i];
		const level = Number(m[1]) as 2 | 3;
		const attrs = m[2] ?? '';
		const inner = m[3] ?? '';
		const idMatch = attrs.match(/\bid="([^"]+)"/i);
		const title = stripTagsToText(inner).replace(/:$/, '').trim();
		const start = (m.index ?? 0) + m[0].length;
		const end = i + 1 < matches.length ? (matches[i + 1].index ?? working.length) : working.length;
		sections.push({
			level,
			id: idMatch?.[1] ?? hashId('sec', title),
			title,
			headingHtml: m[0],
			bodyHtml: working.slice(start, end).trim()
		});
	}

	return { introHtml, sections, footnotesHtml };
}

/**
 * Parse a rendered recipe once at build time into structured ingredients, steps, notes,
 * and Schema.org Recipe JSON-LD. Drives scaling, checkboxes, Cook Mode, and SEO metadata
 * from one source of truth.
 */
export function parseRecipe(recipe: RenderedContent): ParsedRecipe {
	const { introHtml, sections, footnotesHtml } = splitHtmlSections(recipe.html);

	const ingredientGroups: ParsedIngredientGroup[] = [];
	const stepsSections: ParsedRecipe['stepsSections'] = [];
	const steps: ParsedStepItem[] = [];
	const notesParts: string[] = [];

	let currentRole: SectionRole = 'ingredients';

	for (const sec of sections) {
		if (sec.level === 2) {
			currentRole = classifyH2(sec.title);
		}

		if (currentRole === 'ingredients') {
			const items: ParsedIngredientItem[] = [];
			const introPieces: string[] = [];
			let lastIdx = 0;

			for (const list of findTopLevelLists(sec.bodyHtml)) {
				const before = sec.bodyHtml.slice(lastIdx, list.start).trim();
				if (before) introPieces.push(before);
				for (const rawLi of extractTopLevelListItems(list.innerHtml)) {
					items.push(parseIngredientLi(rawLi, sec.title));
				}
				lastIdx = list.end;
			}
			const after = sec.bodyHtml.slice(lastIdx).trim();
			if (after) introPieces.push(after);

			ingredientGroups.push({
				id: sec.id,
				title: sec.title,
				level: sec.level,
				introHtml: introPieces.join('\n'),
				items
			});
		} else if (currentRole === 'steps') {
			const blocks: ParsedRecipe['stepsSections'][number]['blocks'] = [];
			// Walk top-level <ol>, <ul>, <p>, <hr>, <table> in order with balanced nesting
			// so prose instructions outside <ol> and nested sub-lists inside <li> are never dropped.
			const topBlocks = findTopLevelBlocks(sec.bodyHtml);
			const hasOrderedSteps = topBlocks.some((b) => b.tag === 'ol');

			for (const bm of topBlocks) {
				const { tag, full, innerHtml } = bm;
				if (tag === 'ol' || (tag === 'ul' && !hasOrderedSteps)) {
					for (const rawLi of extractTopLevelListItems(innerHtml)) {
						const unwrapped = unwrapListItemHtml(rawLi);
						const plainText = stripTagsToText(unwrapped);
						if (!plainText) continue;
						const step: ParsedStepItem = {
							id: hashId('step', `${sec.title.toLowerCase()}::${plainText.toLowerCase()}`),
							sectionTitle: sec.title,
							index: steps.length + 1,
							html: unwrapped,
							plainText
						};
						steps.push(step);
						blocks.push({ type: 'step', step });
					}
				} else if (tag === 'p') {
					const plainText = stripTagsToText(full);
					// Treat substantive instructional paragraphs (outside meta lines like "feeds 3-4 ppl"
					// or short lead-ins ending in ":") as cookable steps so nothing gets dropped in Cook Mode.
					const isLeadIn = plainText.endsWith(':') && plainText.length < 70;
					const isMeta = /^(this recipe feeds|optional:|serve with|serves\b|note:|caution:|presto|and thats all|and presto|makes good)/i.test(
						plainText
					);
					if (plainText && !isLeadIn && !isMeta && (!hasOrderedSteps || /\b(bake|cook|cover|simmer|fry|stir|add|serve|mix|blend|pour|drain|boil|heat)\b/i.test(plainText))) {
						const inner = innerHtml.trim();
						const step: ParsedStepItem = {
							id: hashId('step', `${sec.title.toLowerCase()}::${plainText.toLowerCase()}`),
							sectionTitle: sec.title,
							index: steps.length + 1,
							html: inner,
							plainText
						};
						steps.push(step);
						blocks.push({ type: 'step', step });
					} else {
						blocks.push({ type: 'html', html: full });
					}
				} else {
					blocks.push({ type: 'html', html: full });
				}
			}

			stepsSections.push({
				id: sec.id,
				title: sec.title,
				level: sec.level,
				blocks
			});
		} else {
			notesParts.push(`${sec.headingHtml}\n${sec.bodyHtml}`);
		}
	}

	const allIngredients = ingredientGroups.flatMap((g) => g.items);
	const canUseCookMode = allIngredients.length > 0 && steps.length > 0;

	let jsonLd: string | null = null;
	if (canUseCookMode) {
		const schema: Record<string, unknown> = {
			'@context': 'https://schema.org',
			'@type': 'Recipe',
			name: recipe.title,
			author: { '@type': 'Person', name: 'Khalid Omar' },
			url: `${SITE_URL}${recipe.url}`,
			datePublished: recipe.date,
			...(recipe.updated ? { dateModified: recipe.updated } : {}),
			description: recipe.summary || stripTagsToText(introHtml) || recipe.excerpt,
			...(recipe.servings ? { recipeYield: `${recipe.servings} servings` } : {}),
			recipeIngredient: allIngredients.map((i) => i.plainText),
			recipeInstructions: steps.map((s) => ({
				'@type': 'HowToStep',
				text: s.plainText
			}))
		};
		// Escape `<` so JSON-LD can never break out of a `<script>` tag
		jsonLd = JSON.stringify(schema).replace(/</g, '\\u003c');
	}

	return {
		introHtml,
		ingredientGroups,
		stepsSections,
		steps,
		notesHtml: notesParts.join('\n'),
		footnotesHtml,
		canUseCookMode,
		jsonLd
	};
}
