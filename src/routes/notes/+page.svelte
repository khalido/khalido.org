<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Notes & Links — khalido.org</title>
</svelte:head>

<div class="max-w-3xl">
	<header class="mb-6">
		<h1 class="text-2xl font-bold tracking-tight text-stone-900">Notes &amp; Links</h1>
		<p class="mt-1 text-sm text-stone-500">
			Short observations, links, quotes, and TILs — rendered in full.
		</p>
	</header>

	<div class="divide-y divide-stone-100">
		{#each data.notes as note (note.slug)}
			<article class="py-5 first:pt-1">
				<div class="flex flex-wrap items-baseline gap-x-2.5 text-xs text-stone-400">
					<span class="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">{note.kind}</span>
					{#if note.hasExplicitTitle}
						<a
							href={resolve('/notes/[slug]', { slug: note.slug })}
							class="text-sm font-semibold text-stone-900 hover:underline"
						>
							{note.title}
						</a>
					{/if}
					{#if note.date}<time datetime={note.date} class="font-mono">{note.date}</time>{/if}
					{#if note.via}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<span>
							via
							<a href={note.via} target="_blank" rel="noopener noreferrer" class="underline hover:text-stone-700">
								{note.viaTitle || note.via}
							</a>
						</span>
						<!-- eslint-enable -->
					{/if}
					<a href={resolve('/notes/[slug]', { slug: note.slug })} class="ml-auto font-mono hover:text-stone-700">
						#
					</a>
				</div>
				<div class="prose prose-sm mt-2 max-w-none">
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					{@html note.html}
				</div>
				{#if note.tags.length}
					<div class="mt-2.5 flex flex-wrap gap-1.5">
						{#each note.tags as tag (tag)}
							<a href={resolve('/tags/[tag]', { tag })} class="text-xs text-pink-600/90 hover:underline">
								#{tag}
							</a>
						{/each}
					</div>
				{/if}
			</article>
		{/each}
	</div>
</div>
