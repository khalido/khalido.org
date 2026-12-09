<script lang="ts">
	import { browser } from '$app/env';
	import SydneyClock from './_SydneyClock.svelte';
</script>

<svelte:head>
	<title>Sydney Clock Change — khalido.org</title>
</svelte:head>

{#if browser}
	<SydneyClock />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading Sydney Clock Change…</div>
{/if}
