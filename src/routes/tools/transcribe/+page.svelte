<script lang="ts">
	import { browser } from '$app/env';
	import Transcribe from './_Transcribe.svelte';
</script>

<svelte:head>
	<title>Transcribe — Browser ASR — khalido.org</title>
	<meta name="referrer" content="no-referrer" />
</svelte:head>

{#if browser}
	<Transcribe />
{:else}
	<section class="space-y-2">
		<h1 class="text-2xl font-bold tracking-tight text-stone-900">Browser Transcribe</h1>
		<p class="text-sm text-stone-500">Loading browser transcription tool…</p>
	</section>
{/if}
