<script lang="ts">
	import { browser } from '$app/env';
	import LayerChartTest from './_LayerChartTest.svelte';
</script>

<svelte:head>
	<title>LayerChart Test — khalido.org</title>
</svelte:head>

{#if browser}
	<LayerChartTest />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading LayerChart Test…</div>
{/if}
