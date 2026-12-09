<script lang="ts">
	import { browser } from '$app/env';
	import TimeCompare from './_TimeCompare.svelte';
</script>

<svelte:head>
	<title>Timezone Converter — khalido.org</title>
</svelte:head>

{#if browser}
	<TimeCompare />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading Timezone Converter…</div>
{/if}
