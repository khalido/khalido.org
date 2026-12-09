<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let extraTag = $derived.by(() => {
		void data.tag;
		return '';
	});

	const filtered = $derived(
		extraTag ? data.items.filter((i) => i.tags.includes(extraTag)) : data.items
	);
</script>

<svelte:head>
	<title>#{data.tag} — khalido.org</title>
</svelte:head>

<div class="max-w-3xl">
	<header class="mb-6">
		<div class="text-xs text-stone-400">
			<a href={resolve('/tags')} class="hover:text-stone-700 hover:underline">tags</a> /
		</div>
		<h1 class="mt-1 text-2xl font-bold tracking-tight text-stone-900">#{data.tag}</h1>
		<p class="mt-1 text-sm text-stone-500">{filtered.length} items</p>
	</header>

	{#if data.relatedTags.length > 0}
		<div class="mb-6 flex flex-wrap items-center gap-1.5 text-xs">
			<span class="text-stone-400">Also tagged:</span>
			{#if extraTag}
				<button
					type="button"
					onclick={() => (extraTag = '')}
					class="rounded bg-stone-900 px-2 py-0.5 font-medium text-white"
				>
					#{extraTag} ×
				</button>
			{/if}
			{#each data.relatedTags.slice(0, 12) as rt (rt.name)}
				{#if rt.name !== extraTag}
					<button
						type="button"
						onclick={() => (extraTag = rt.name)}
						class="rounded bg-stone-100 px-2 py-0.5 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
					>
						#{rt.name} <span class="text-stone-400">{rt.count}</span>
					</button>
				{/if}
			{/each}
		</div>
	{/if}

	<ul class="divide-y divide-stone-100">
		{#each filtered as item (item.id)}
			<li class="py-3.5 first:pt-1">
				<div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
					<span class="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-500">
						{item.drawer}
					</span>
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<a href={item.url} class="font-semibold text-stone-900 hover:underline">
						{item.title}
					</a>
					<!-- eslint-enable -->
					<time datetime={item.date} class="ml-auto font-mono text-xs text-stone-400">
						{item.date || '—'}
					</time>
				</div>
				{#if item.excerpt}
					<p class="mt-1 text-sm text-stone-600">{item.excerpt}</p>
				{/if}
			</li>
		{/each}
	</ul>
</div>
