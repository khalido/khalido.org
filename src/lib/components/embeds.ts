import type { EmbedLoader } from '#lib/content-kit/types.ts';

/**
 * Global Svelte components usable in any `.md` post via standard MDX/MDsveX PascalCase tags
 * (e.g. `<QuickChart ... />`, `<OilPriceChart />`) or runnable fences (```` ```js run ````).
 * Every entry is lazy-imported so regular markdown posts pay zero JS bundle cost.
 */
export const GLOBAL_EMBEDS: Record<string, EmbedLoader> = {
	CodeRunner: () => import('./CodeRunner.svelte'),
	OilPriceChart: () => import('./OilPriceChart.svelte'),
	QuickChart: () => import('./QuickChart.svelte')
};

/**
 * Lazy map of colocated bespoke Svelte components inside content folders, e.g.:
 *   content/posts/aus-housing-income/index.md
 *   content/posts/aus-housing-income/_IncomeHouseMatrix.svelte  (or IncomeHouseMatrix.svelte)
 *
 * Vite code-splits each colocated `.svelte` file into its own chunk automatically.
 */
const colocatedModules = import.meta.glob('/content/**/*.svelte') as Record<string, EmbedLoader>;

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
