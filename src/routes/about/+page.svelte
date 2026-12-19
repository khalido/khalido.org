<script lang="ts">
	import Sidenotes from '#lib/components/Sidenotes.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let articleEl = $state<HTMLElement | null>(null);
	const hasFootnotes = $derived(data.html.includes('data-footnotes'));
</script>

<svelte:head>
	<title>About — khalido.org</title>
</svelte:head>

<div class={hasFootnotes ? 'lg:grid lg:grid-cols-[minmax(0,42rem)_15.5rem] lg:justify-between lg:gap-10' : ''}>
	<article bind:this={articleEl} class="prose min-w-0 max-w-2xl {hasFootnotes ? 'has-sidenotes' : ''}">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html data.html}
	</article>

	{#if hasFootnotes}
		<Sidenotes {articleEl} compact />
	{/if}
</div>
