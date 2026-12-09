<script lang="ts">
	import { browser } from '$app/env';
	import WordCounter from './_WordCounter.svelte';
</script>

<svelte:head>
	<title>Word Counter — khalido.org</title>
</svelte:head>

{#if browser}
	<WordCounter />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading Word Counter…</div>
{/if}
