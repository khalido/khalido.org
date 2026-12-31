<script lang="ts">
	import ArticleLayout from '#lib/components/ArticleLayout.svelte';
	import OilPriceChart from '#lib/components/OilPriceChart.svelte';

	const meta = {
		slug: 'oil-prices',
		drawer: 'posts' as const,
		title: 'Oil Prices',
		hasExplicitTitle: true,
		date: '2026-12-09',
		summary: 'Brent crude oil prices adjusted for inflation since 1987, plus live-refreshable recent daily prices.',
		tags: ['oil', 'energy', 'data'],
		mdUrl: null
	};
</script>

<svelte:head>
	<title>Oil Prices — khalido.org</title>
</svelte:head>

<ArticleLayout {meta}>
	<p class="text-sm text-stone-500">
		Brent crude oil prices adjusted for inflation since 1987, plus live-refreshable recent daily prices.
	</p>
	<OilPriceChart />
</ArticleLayout>
