<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.post.title} — khalido.org</title>
</svelte:head>

<article class="max-w-3xl">
	<header class="mb-6">
		<h1 class="text-3xl font-bold tracking-tight text-stone-900">{data.post.title}</h1>
		<div class="mt-2 flex flex-wrap items-center gap-3 text-xs text-stone-500">
			{#if data.post.date}
				<time datetime={data.post.date}>{data.post.date}</time>
			{/if}
			{#if data.post.tags.length}
				<div class="flex flex-wrap gap-1.5">
					{#each data.post.tags as tag (tag)}
						<span class="rounded bg-stone-100 px-1.5 py-0.5 text-stone-600">#{tag}</span>
					{/each}
				</div>
			{/if}
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a href="/posts/{data.post.slug}.md" class="ml-auto font-mono text-stone-400 hover:text-stone-700">
				.md
			</a>
			<!-- eslint-enable -->
		</div>
	</header>

	{#if data.post.headings.length > 2}
		<details class="mb-6 rounded-md border border-stone-200 bg-stone-50/70 px-4 py-2.5 text-sm">
			<summary class="cursor-pointer font-medium text-stone-700">Contents</summary>
			<ul class="mt-2 space-y-1 text-xs text-stone-600">
				{#each data.post.headings as h (h.slug)}
					<li style:padding-left={`${Math.max(0, h.depth - 2) * 0.75}rem`}>
						<a href={`#${h.slug}`} class="hover:text-stone-900 hover:underline">{h.text}</a>
					</li>
				{/each}
			</ul>
		</details>
	{/if}

	<div class="prose max-w-none">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html data.post.html}
	</div>
</article>
