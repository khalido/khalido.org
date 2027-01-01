<script lang="ts">
	import { resolve } from '$app/paths';
	import StreamFilter from '#lib/components/StreamFilter.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Recipes — khalido.org</title>
</svelte:head>

<div class="max-w-2xl space-y-5">
	<div class="flex flex-wrap items-baseline justify-between gap-3">
		<StreamFilter active="recipes" />
		<span class="font-mono text-xs text-stone-400">{data.recipes.length} recipes</span>
	</div>

	<ul class="divide-y divide-stone-100 border-t border-stone-200">
		{#each data.recipes as recipe (recipe.slug)}
			<li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
				<a
					href={resolve('/recipes/[slug]', { slug: recipe.slug })}
					class="font-medium text-stone-950 hover:text-blue-700 hover:underline"
				>
					{recipe.title}
				</a>
				<div class="flex items-baseline gap-3 font-mono text-xs text-stone-400">
					{#if recipe.tags.length}
						<span class="text-stone-500">
							{#each recipe.tags as tag, ti (tag)}
								{#if ti > 0}<span class="text-stone-300">, </span>{/if}<a
									href={resolve('/tags/[tag]', { tag })}
									class="hover:text-blue-700 hover:underline"
								>{tag}</a>
							{/each}
						</span>
					{/if}
					{#if recipe.date}
						<time datetime={recipe.date}>{recipe.date.slice(0, 7)}</time>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
</div>
