<script lang="ts">
	import { resolve } from '$app/paths';
	import StreamFilter from '#lib/components/StreamFilter.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Posts — khalido.org</title>
</svelte:head>

<div class="max-w-2xl space-y-5">
	<div class="flex flex-wrap items-baseline justify-between gap-3">
		<StreamFilter active="posts" />
		<span class="font-mono text-xs text-stone-400">{data.posts.length} posts</span>
	</div>

	<ul class="divide-y divide-stone-100 border-t border-stone-200">
		{#each data.posts as post (post.slug)}
			<li class="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-baseline sm:gap-4">
				<time datetime={post.date} class="shrink-0 font-mono text-xs text-stone-400">
					{post.date || '—'}
				</time>
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a href={post.url} class="font-medium text-stone-950 hover:text-blue-700 hover:underline">
					{post.title}
				</a>
				<!-- eslint-enable -->
				{#if post.tags.length}
					<div class="flex flex-wrap gap-1.5 font-mono text-xs text-stone-500 sm:ml-auto">
						{#each post.tags.slice(0, 3) as tag, ti (tag)}
							{#if ti > 0}<span class="text-stone-300">,</span>{/if}<a
								href={resolve('/tags/[tag]', { tag })}
								class="hover:text-blue-700 hover:underline"
							>
								{tag}
							</a>
						{/each}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</div>
