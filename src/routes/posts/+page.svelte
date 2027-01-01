<script lang="ts">
	import { resolve } from '$app/paths';
	import StreamFilter from '#lib/components/StreamFilter.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Posts — khalido.org</title>
</svelte:head>

<div class="max-w-2xl space-y-6">
	<StreamFilter active="posts" />

	<header>
		<h1 class="text-2xl font-bold tracking-tight text-stone-900">Posts</h1>
		<p class="mt-1 text-sm text-stone-500">
			{data.posts.length} posts — single-page archive (Ctrl+F friendly).
		</p>
	</header>

	<ul class="divide-y divide-stone-100">
		{#each data.posts as post (post.slug)}
			<li class="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-baseline sm:gap-4">
				<time datetime={post.date} class="shrink-0 font-mono text-xs text-stone-400">
					{post.date || '—'}
				</time>
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a href={post.url} class="font-medium text-stone-900 hover:underline">
					{post.title}
				</a>
				<!-- eslint-enable -->
				{#if post.tags.length}
					<div class="flex flex-wrap gap-1.5 sm:ml-auto">
						{#each post.tags.slice(0, 3) as tag (tag)}
							<a
								href={resolve('/tags/[tag]', { tag })}
								class="text-xs text-pink-600/80 hover:underline"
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
