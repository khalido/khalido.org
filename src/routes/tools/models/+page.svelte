<script lang="ts">
	import { browser } from '$app/env';
	import ModelsExplorer from './_ModelsExplorer.svelte';
</script>

<svelte:head>
	<title>AI Models — khalido.org</title>
</svelte:head>

{#if browser}
	<ModelsExplorer />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading AI Models…</div>
{/if}
