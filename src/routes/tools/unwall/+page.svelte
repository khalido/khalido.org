<script lang="ts">
	import { browser } from '$app/env';
	import Unwall from './_Unwall.svelte';
</script>

<svelte:head>
	<title>Unwall — khalido.org</title>
</svelte:head>

{#if browser}
	<Unwall />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading Unwall…</div>
{/if}
