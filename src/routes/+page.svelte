<script lang="ts">
	import { resolve } from '$app/paths';
	import ContentStream from '#lib/components/ContentStream.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>khalido.org</title>
	<meta
		name="description"
		content="Khalid Omar's personal blog — posts, notes, books, recipes, and interactive browser tools."
	/>
</svelte:head>

<div class="lg:grid lg:grid-cols-[minmax(0,42rem)_15.5rem] lg:items-start lg:justify-between lg:gap-10">
	<ContentStream items={data.items} richCount={18} />

	<!-- Clean sidebar: readable tags + quiet archive links -->
	<aside class="mt-8 space-y-6 border-t border-stone-200 pt-5 lg:sticky lg:top-6 lg:mt-0 lg:border-t-0 lg:pt-0">
		<div>
			<div class="flex items-baseline justify-between">
				<h2 class="text-xs font-semibold uppercase tracking-wider text-stone-400">Tags</h2>
				<a href={resolve('/tags')} class="text-xs text-stone-400 hover:text-stone-700">all →</a>
			</div>
			<div class="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5 text-sm">
				{#each data.topTags as t (t.tag)}
					<a
						href={resolve('/tags/[tag]', { tag: t.tag })}
						class="text-stone-600 hover:text-pink-600 hover:underline"
					>
						{t.tag}
					</a>
				{/each}
			</div>
		</div>

		<div class="border-t border-stone-100 pt-4 text-sm text-stone-500">
			<div class="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-400">Archive</div>
			<div class="flex flex-wrap gap-x-3 gap-y-1">
				<a href={resolve('/posts')} class="hover:text-stone-900 hover:underline">posts</a>
				<a href={resolve('/notes')} class="hover:text-stone-900 hover:underline">notes</a>
				<a href={resolve('/books')} class="hover:text-stone-900 hover:underline">books</a>
				<a href={resolve('/recipes')} class="hover:text-stone-900 hover:underline">recipes</a>
				<a href={resolve('/tools')} class="hover:text-stone-900 hover:underline">tools</a>
			</div>
		</div>
	</aside>
</div>
