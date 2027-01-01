import type { EmbedLoader } from '#lib/content-kit/types.ts';

/**
 * Global Svelte components usable in any `.md` post via standard MDX/MDsveX PascalCase tags
 * (e.g. `<Chart ... />`, `<YouTube id="..." />`) or runnable fences (```` ```js run ````).
 * Every entry is lazy-imported so regular markdown posts pay zero JS bundle cost.
 *
 * Route-specific components (like `OilPriceChart.svelte`) are imported directly by their
 * own route instead of living here.
 */
export const GLOBAL_EMBEDS: Record<string, EmbedLoader> = {
	CodeRunner: () => import('./CodeRunner.svelte'),
	Chart: () => import('./QuickChart.svelte'),
	QuickChart: () => import('./QuickChart.svelte'),
	YouTube: () => import('./YouTube.svelte'),
	Tweet: () => import('./Tweet.svelte'),
	DatasetteLite: () => import('./DatasetteLite.svelte')
};

/**
 * Lazy map of colocated bespoke Svelte components inside content folders, e.g.:
 *   content/posts/aus-housing-income/index.md
 *   content/posts/aus-housing-income/_IncomeHouseMatrix.svelte  (or IncomeHouseMatrix.svelte)
 *
 * Draft post folders are excluded in production builds so unpublished charts/data
 * don't leak into public `_app/immutable/chunks/`. Remove a folder's negation when publishing.
 */
const colocatedModules = (
	import.meta.env.DEV
		? import.meta.glob('/content/**/*.svelte')
		: import.meta.glob([
				'/content/**/*.svelte',
				'!/content/posts/aus-housing-income/*.svelte',
				'!/content/posts/blogging-in-2027/*.svelte',
				'!/content/posts/global-ai-compute-datasette/*.svelte'
			])
) as Record<string, EmbedLoader>;

/**
 * Resolve a PascalCase component name for a given markdown document:
 * 1. Colocated inside the same folder (`<Name>.svelte` or `_<Name>.svelte`)
 * 2. Global registry (`GLOBAL_EMBEDS`)
 */
export function resolveEmbed(name: string, sourcePath?: string): EmbedLoader | undefined {
	if (sourcePath) {
		const normalized = sourcePath.replace(/\\/g, '/').replace(/^\/+/, '');
		const dir = normalized.includes('/') ? normalized.slice(0, normalized.lastIndexOf('/')) : '';
		if (dir) {
			const direct = `/content/${dir.replace(/^content\//, '')}/${name}.svelte`;
			const underscored = `/content/${dir.replace(/^content\//, '')}/_${name}.svelte`;
			if (colocatedModules[direct]) return colocatedModules[direct];
			if (colocatedModules[underscored]) return colocatedModules[underscored];
		}
	}
	return GLOBAL_EMBEDS[name];
}
