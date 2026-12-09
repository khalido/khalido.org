<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Tags — khalido.org</title>
</svelte:head>

<div class="max-w-3xl">
	<header class="mb-6">
		<h1 class="text-2xl font-bold tracking-tight text-stone-900">Tags</h1>
		<p class="mt-1 text-sm text-stone-500">
			{data.tags.length} tags across posts, notes, books, recipes, and tools.
		</p>
	</header>

	<div class="flex flex-wrap gap-2">
		{#each data.tags as item (item.tag)}
			<a
				href={resolve('/tags/[tag]', { tag: item.tag })}
				class="inline-flex items-baseline gap-1.5 rounded-md border border-stone-200 px-2.5 py-1 text-sm text-stone-700 transition-colors hover:border-pink-300 hover:bg-pink-50 hover:text-pink-700"
			>
				<span>#{item.tag}</span>
				<span class="font-mono text-xs text-stone-400">{item.count}</span>
			</a>
		{/each}
	</div>
</div>
