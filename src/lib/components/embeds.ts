import type { EmbedLoader } from '#lib/content-kit/types.ts';

/**
 * Svelte components usable directly inside plain `.md` posts using standard
 * MDX / MDsveX PascalCase tags (e.g. `<OilPriceChart />`, `<QuickChart src="..." />`)
 * or runnable JS fences (```` ```js run ```` → `CodeRunner`).
 *
 * Every entry is lazy-imported so regular markdown posts pay zero JS bundle cost.
 */
export const EMBEDS: Record<string, EmbedLoader> = {
	CodeRunner: () => import('./CodeRunner.svelte'),
	OilPriceChart: () => import('./OilPriceChart.svelte'),
	QuickChart: () => import('./QuickChart.svelte')
};
