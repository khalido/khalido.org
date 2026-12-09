<script lang="ts">
	import OilPriceChart from '#lib/components/OilPriceChart.svelte';
</script>

<svelte:head>
	<title>Oil Prices — khalido.org</title>
</svelte:head>

<article class="max-w-3xl">
	<header class="mb-4">
		<h1 class="text-3xl font-bold tracking-tight text-stone-900">Oil Prices</h1>
		<p class="mt-1 text-sm text-stone-500">
			Brent crude oil prices adjusted for inflation, plus latest 30 trading days snapshot.
		</p>
	</header>

	<OilPriceChart />
</article>
