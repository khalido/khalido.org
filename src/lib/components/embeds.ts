import type { EmbedLoader } from '#lib/content-kit/types.ts';

/**
 * Svelte components available inside plain `.md` posts via:
 *   - ```` ```js run title="Demo" ````  → mounts `coderunner`
 *   - `::embed[oil-chart]`              → mounts `oil-chart`
 *
 * Every entry is lazy-imported so regular markdown posts pay zero JS bundle cost.
 */
export const EMBEDS: Record<string, EmbedLoader> = {
	coderunner: () => import('./CodeRunner.svelte'),
	'oil-chart': () => import('./OilPriceChart.svelte')
};
