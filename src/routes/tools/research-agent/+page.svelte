<script lang="ts">
	import { browser } from '$app/env';
	import ResearchAgent from './_ResearchAgent.svelte';
</script>

<svelte:head>
	<title>Research Agent — khalido.org</title>
</svelte:head>

{#if browser}
	<ResearchAgent />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading Research Agent…</div>
{/if}
