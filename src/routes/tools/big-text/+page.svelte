<script lang="ts">
	import { browser } from '$app/env';
	import BigText from './_BigText.svelte';
</script>

<svelte:head>
	<title>Big Text — khalido.org</title>
</svelte:head>

{#if browser}
	<BigText />
{:else}
	<div class="py-8 text-sm text-stone-500">Loading Big Text…</div>
{/if}
