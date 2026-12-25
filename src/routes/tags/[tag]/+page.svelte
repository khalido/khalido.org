<script lang="ts">
	import { onMount } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ContentStream from '#lib/components/ContentStream.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let extraTag = $derived.by(() => {
		void data.tag;
		return '';
	});

	onMount(() => {
		const initial = new URLSearchParams(window.location.search).get('with');
		if (initial && data.relatedTags.some((rt) => rt.name === initial)) {
			extraTag = initial;
		}
	});

	function setExtraTag(next: string) {
		extraTag = next;
		const url = new URL(window.location.href);
		if (next) url.searchParams.set('with', next);
		else url.searchParams.delete('with');
		replaceState(url, {});
	}

	const filtered = $derived(
		extraTag ? data.items.filter((i) => i.tags.includes(extraTag)) : data.items
	);
</script>

<svelte:head>
	<title>{data.tag} — khalido.org</title>
	<link
		rel="alternate"
		type="application/rss+xml"
		title="{data.tag} — khalido.org"
		href="/tags/{data.tag}/rss.xml"
	/>
</svelte:head>

<div class="max-w-2xl">
	<header class="mb-6">
		<div class="text-xs text-stone-400">
			<a href={resolve('/tags')} class="hover:text-stone-700 hover:underline">tags</a> /
		</div>
		<div class="mt-1 flex items-baseline justify-between gap-3">
			<h1 class="text-2xl font-bold tracking-tight text-stone-900">{data.tag}</h1>
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href="/tags/{data.tag}/rss.xml"
				class="font-mono text-xs text-stone-400 hover:text-stone-700 hover:underline"
			>
				RSS
			</a>
			<!-- eslint-enable -->
		</div>
		<p class="mt-1 text-sm text-stone-500">
			{filtered.length} {filtered.length === 1 ? 'item' : 'items'}
		</p>
	</header>

	{#if data.relatedTags.length > 0}
		<div class="mb-6 flex flex-wrap items-center gap-1.5 text-xs">
			<span class="text-stone-400">Also tagged:</span>
			{#if extraTag}
				<button
					type="button"
					onclick={() => setExtraTag('')}
					class="rounded bg-stone-900 px-2 py-0.5 font-medium text-white"
				>
					{extraTag} ×
				</button>
			{/if}
			{#each data.relatedTags.slice(0, 14) as rt (rt.name)}
				{#if rt.name !== extraTag}
					<button
						type="button"
						onclick={() => setExtraTag(rt.name)}
						class="rounded bg-stone-100 px-2 py-0.5 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
					>
						{rt.name} <span class="text-stone-400">{rt.count}</span>
					</button>
				{/if}
			{/each}
		</div>
	{/if}

	<ContentStream items={filtered} hideTag={data.tag} />
</div>
