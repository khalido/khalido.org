<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type StreamItem = (typeof data.items)[number];

	// Latest 18 items get full excerpts / inline short notes; older years stay crisp & scannable
	const recentIds = $derived(new Set(data.items.slice(0, 18).map((item) => item.id)));

	const yearGroups = $derived.by(() => {
		const groups: Array<{ year: string; items: StreamItem[] }> = [];
		const map = new Map<string, StreamItem[]>();
		for (const item of data.items) {
			const year = item.date?.slice(0, 4) || 'Other';
			let list = map.get(year);
			if (!list) {
				list = [];
				map.set(year, list);
				groups.push({ year, items: list });
			}
			list.push(item);
		}
		return groups;
	});

	function formatMonthDay(iso: string): string {
		if (!iso) return '';
		const d = new Date(iso + 'T00:00:00Z');
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
	}
</script>

<svelte:head>
	<title>khalido.org</title>
	<meta
		name="description"
		content="Khalid Omar's personal blog — posts, notes, books, recipes, and interactive browser tools."
	/>
</svelte:head>

<div class="lg:grid lg:grid-cols-[minmax(0,42rem)_15.5rem] lg:items-start lg:justify-between lg:gap-10">
	<div class="min-w-0 space-y-7">
		{#each yearGroups as group (group.year)}
			<section>
				<h2 class="mb-2 border-b border-stone-200 pb-1 font-mono text-xs font-semibold tracking-wider text-stone-400">
					{group.year}
				</h2>
				<div class="divide-y divide-stone-100">
					{#each group.items as item (item.id)}
						{@const isRecent = recentIds.has(item.id)}
						<article class={isRecent ? 'py-2.5 first:pt-1' : 'py-1.5 first:pt-1'}>
							{#if isRecent && item.drawer === 'notes' && item.html}
								<div class="flex flex-wrap items-baseline gap-x-2 text-xs text-stone-400">
									<span class="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">
										{item.kind}
									</span>
									{#if item.hasExplicitTitle}
										<!-- eslint-disable svelte/no-navigation-without-resolve -->
										<a href={item.url} class="text-sm font-semibold text-stone-900 hover:underline">
											{item.title}
										</a>
										<!-- eslint-enable -->
									{/if}
									{#if item.link && item.linkHost}
										<!-- eslint-disable svelte/no-navigation-without-resolve -->
										<a
											href={item.link}
											target="_blank"
											rel="noopener noreferrer"
											class="font-mono text-[11px] text-stone-500 hover:text-blue-700 hover:underline"
										>
											{item.linkHost} ↗
										</a>
										<!-- eslint-enable -->
									{/if}
									{#if item.tags.length}
										<span class="inline-flex flex-wrap gap-2">
											{#each item.tags as tag (tag)}
												<a href={resolve('/tags/[tag]', { tag })} class="text-pink-600/85 hover:underline">
													{tag}
												</a>
											{/each}
										</span>
									{/if}
									<span class="ml-auto flex items-center gap-2 font-mono text-[11px]">
										{#if item.date}<time datetime={item.date}>{formatMonthDay(item.date)}</time>{/if}
										<!-- eslint-disable svelte/no-navigation-without-resolve -->
										<a href={item.url} class="hover:text-stone-700" title="Permalink">#</a>
										<!-- eslint-enable -->
									</span>
								</div>
								<div class="prose prose-sm mt-1 max-w-none">
									<!-- eslint-disable-next-line svelte/no-at-html-tags -->
									{@html item.html}
								</div>
							{:else}
								<div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
									{#if item.drawer === 'tools'}
										<span class="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
											tool
										</span>
									{:else if item.drawer === 'notes'}
										<span class="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
											{item.kind}
										</span>
									{/if}
									<!-- eslint-disable svelte/no-navigation-without-resolve -->
									<a
										href={item.url}
										class="{isRecent ? 'text-[15px] font-semibold' : 'text-sm font-medium'} text-stone-900 hover:underline"
									>
										{item.title}
									</a>
									<!-- eslint-enable -->
									{#if typeof item.rating === 'number'}
										<span class="font-mono text-xs text-amber-600">★{item.rating}</span>
									{/if}
									{#if item.tags.length}
										<span class="inline-flex flex-wrap gap-2 text-xs">
											{#each item.tags.slice(0, 3) as tag (tag)}
												<a
													href={resolve('/tags/[tag]', { tag })}
													class="text-pink-600/80 hover:underline"
												>
													{tag}
												</a>
											{/each}
										</span>
									{/if}
									{#if item.date}
										<time datetime={item.date} class="ml-auto shrink-0 font-mono text-[11px] text-stone-400">
											{formatMonthDay(item.date)}
										</time>
									{/if}
								</div>
								{#if isRecent && item.excerpt}
									<p class="mt-0.5 text-sm leading-snug text-stone-600">{item.excerpt}</p>
								{/if}
							{/if}
						</article>
					{/each}
				</div>
			</section>
		{/each}
	</div>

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
