<script lang="ts">
	import { resolve } from '$app/paths';
	import StreamFilter from '#lib/components/StreamFilter.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Recipes — khalido.org</title>
</svelte:head>

<div class="max-w-2xl space-y-6">
	<StreamFilter active="recipes" />

	<header>
		<h1 class="text-2xl font-bold tracking-tight text-stone-900">Recipes</h1>
		<p class="mt-1 text-sm text-stone-500">
			{data.recipes.length} recipes — single-page kitchen index.
		</p>
	</header>

	<ul class="divide-y divide-stone-100">
		{#each data.recipes as recipe (recipe.slug)}
			<li class="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-baseline sm:gap-4">
				<time datetime={recipe.date} class="shrink-0 font-mono text-xs text-stone-400">
					{recipe.date || '—'}
				</time>
				<a href={resolve('/recipes/[slug]', { slug: recipe.slug })} class="font-medium text-stone-900 hover:underline">
					{recipe.title}
				</a>
				{#if recipe.tags.length}
					<div class="flex flex-wrap gap-1.5 sm:ml-auto">
						{#each recipe.tags as tag (tag)}
							<a href={resolve('/tags/[tag]', { tag })} class="text-xs text-pink-600/80 hover:underline">
								{tag}
							</a>
						{/each}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</div>
