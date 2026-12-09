<script lang="ts">
	import { browser } from '$app/env';
	import AgentTest from './_AgentTest.svelte';
</script>

<svelte:head>
	<title>Oil Price Agent — khalido.org</title>
</svelte:head>

{#if browser}
	<AgentTest />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading Oil Price Agent…</div>
{/if}
