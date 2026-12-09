<script lang="ts">
	import { browser } from '$app/env';
	import Settings from './_Settings.svelte';
</script>

<svelte:head>
	<title>Tool Settings — khalido.org</title>
</svelte:head>

{#if browser}
	<Settings />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading Tool Settings…</div>
{/if}
