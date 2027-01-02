<script lang="ts">
	import { resolve } from '$app/paths';
	import StreamFilter, { type StreamFilterKey } from '#lib/components/StreamFilter.svelte';
	import type { StreamItem } from '#lib/server/stream.ts';

	interface Props {
		items: StreamItem[];
		hideTag?: string;
		showFilter?: boolean;
		activeFilter?: StreamFilterKey;
	}

	let { items, hideTag, showFilter = false, activeFilter = 'all' }: Props = $props();

	const yearGroups = $derived.by(() => {
		const groups: Array<{ year: string; items: StreamItem[] }> = [];
		const byYear: Record<string, StreamItem[]> = {};
		for (const item of items) {
			const year = item.date?.slice(0, 4) || 'Other';
			let list = byYear[year];
			if (!list) {
				list = [];
				byYear[year] = list;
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

	function formatShortMonthYear(iso: string): string {
		if (!iso) return '';
		const d = new Date(iso + 'T00:00:00Z');
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleDateString('en-US', {
			month: 'short',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}

	// Format-mirror tags that are already communicated by the quiet format hint on the meta line
	const FORMAT_TAG: Partial<Record<StreamItem['drawer'], string>> = {
		tools: 'tools',
		books: 'books',
		recipes: 'recipes'
	};

	function visibleTags(item: StreamItem, limit?: number): string[] {
		const mirrorTag = FORMAT_TAG[item.drawer];
		const list = item.tags.filter((t) => t !== hideTag && t !== mirrorTag);
		return limit ? list.slice(0, limit) : list;
	}
</script>

<div class="min-w-0 space-y-6">
	{#if showFilter}
		<StreamFilter active={activeFilter} />
	{/if}

	{#each yearGroups as group (group.year)}
		<section>
			<h2 class="mb-1 border-b border-stone-200 pb-1 font-mono text-xs font-semibold tracking-wider text-stone-400">
				{group.year}
			</h2>
			<div class="divide-y divide-stone-100">
				{#each group.items as item (item.id)}
					{const rowTags = $derived(visibleTags(item, 4))}
					{#if item.drawer === 'notes' && item.html}
						<!-- Simon/Kottke inline aside: dark readable prose, single rule on blockquote only -->
						<article class="py-4 first:pt-2">
							{#if item.hasExplicitTitle}
								<h3 class="mb-1 font-serif text-[17px] font-semibold leading-snug text-stone-950">
									<!-- eslint-disable svelte/no-navigation-without-resolve -->
									<a href={item.url} class="hover:text-blue-700 hover:underline">
										{item.title}
									</a>
									<!-- eslint-enable -->
								</h3>
							{/if}
							<div class="prose prose-aside max-w-none">
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								{@html item.html}
							</div>
							{#if item.truncated}
								<p class="mt-2 font-mono text-[12px]">
									<!-- eslint-disable svelte/no-navigation-without-resolve -->
									<a href={item.url} class="text-stone-600 hover:text-blue-700 hover:underline">
										Continue reading →
									</a>
									<!-- eslint-enable -->
								</p>
							{/if}
							<p class="mt-2 font-mono text-[12px] leading-snug text-stone-500">
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href={item.url} class="mr-1 text-stone-400 hover:text-stone-900" title="Permalink">#</a>
								{#if item.date}
									<a href={item.url} class="hover:text-stone-900 hover:underline">
										<time datetime={item.date}>{formatMonthDay(item.date)}</time>
									</a>
								{/if}
								{#if item.updated && item.updated !== item.date}
									<span class="ml-1 text-stone-400">(upd. {formatShortMonthYear(item.updated)})</span>
								{/if}
								{#if item.link && item.linkHost && !item.linkInBody}
									<span class="mx-1 text-stone-300">·</span>
									<a
										href={item.link}
										target="_blank"
										rel="noopener noreferrer"
										class="text-stone-600 hover:text-blue-700 hover:underline"
									>
										{item.linkHost} ↗
									</a>
								{/if}
								<!-- eslint-enable -->
								{#if rowTags.length}
									<span class="mx-1.5 text-stone-300">/</span>
									{#each rowTags as tag, ti (tag)}
										{#if ti > 0}<span class="text-stone-300">, </span>{/if}<a
											href={resolve('/tags/[tag]', { tag })}
											class="hover:text-blue-700 hover:underline"
										>{tag}</a>
									{/each}
								{/if}
							</p>
						</article>
					{:else if item.drawer === 'notes'}
						<!-- Longer note / code note: readable summary linking to full note -->
						<article class="py-4 first:pt-2">
							<h3 class="font-serif text-[17px] font-semibold leading-snug text-stone-950">
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href={item.url} class="hover:text-blue-700 hover:underline">
									{item.title}
								</a>
								<!-- eslint-enable -->
							</h3>
							{#if item.excerpt && item.hasExplicitTitle}
								<p class="mt-1.5 line-clamp-2 font-serif text-[16px] leading-[1.6] text-stone-700">{item.excerpt}</p>
							{/if}
							<p class="mt-2 font-mono text-[12px] leading-snug text-stone-500">
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href={item.url} class="mr-1 text-stone-400 hover:text-stone-900" title="Permalink">#</a>
								{#if item.date}
									<a href={item.url} class="hover:text-stone-900 hover:underline">
										<time datetime={item.date}>{formatMonthDay(item.date)}</time>
									</a>
								{/if}
								{#if item.link && item.linkHost}
									<span class="mx-1 text-stone-300">·</span>
									<a
										href={item.link}
										target="_blank"
										rel="noopener noreferrer"
										class="text-stone-600 hover:text-blue-700 hover:underline"
									>
										{item.linkHost} ↗
									</a>
								{/if}
								<!-- eslint-enable -->
								{#if rowTags.length}
									<span class="mx-1.5 text-stone-300">/</span>
									{#each rowTags as tag, ti (tag)}
										{#if ti > 0}<span class="text-stone-300">, </span>{/if}<a
											href={resolve('/tags/[tag]', { tag })}
											class="hover:text-blue-700 hover:underline"
										>{tag}</a>
									{/each}
								{/if}
							</p>
						</article>
					{:else}
						<!-- Posts, tools, books, recipes: headline + dark readable excerpt + single Simon-style meta line -->
						<article class="py-4 first:pt-2">
							<h3
								class="font-serif {item.drawer === 'posts'
									? 'text-[19px]'
									: 'text-[17.5px]'} font-semibold leading-snug text-stone-950"
							>
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href={item.url} class="hover:text-blue-700 hover:underline">
									{item.title}
								</a>
								<!-- eslint-enable -->
							</h3>

							{#if item.excerpt}
								<p class="mt-1.5 font-serif text-[16px] leading-[1.6] text-stone-700">{item.excerpt}</p>
							{/if}

							<p class="mt-2 font-mono text-[12px] leading-snug text-stone-500">
								{#if item.date}
									<!-- eslint-disable svelte/no-navigation-without-resolve -->
									<a href={item.url} class="hover:text-stone-900 hover:underline">
										<time datetime={item.date}>{formatMonthDay(item.date)}</time>
									</a>
									<!-- eslint-enable -->
								{/if}
								{#if item.updated && item.updated !== item.date}
									<span class="ml-1 text-stone-400">(upd. {formatShortMonthYear(item.updated)})</span>
								{/if}
								{#if item.drawer === 'tools'}
									<span class="mx-1 text-stone-300">·</span>
									<span class="text-stone-600">tool</span>
								{:else if item.drawer === 'books'}
									<span class="mx-1 text-stone-300">·</span>
									<span class="text-stone-600">book</span>
									{#if item.bookAuthor}
										<span class="mx-1 text-stone-300">·</span>
										<span class="text-stone-600">{item.bookAuthor}</span>
									{/if}
									{#if typeof item.rating === 'number'}
										<span class="ml-1.5 text-amber-600">★{item.rating}</span>
									{/if}
								{:else if item.drawer === 'recipes'}
									<span class="mx-1 text-stone-300">·</span>
									<span class="text-stone-600">recipe</span>
								{/if}
								{#if rowTags.length}
									<span class="mx-1.5 text-stone-300">/</span>
									{#each rowTags as tag, ti (tag)}
										{#if ti > 0}<span class="text-stone-300">, </span>{/if}<a
											href={resolve('/tags/[tag]', { tag })}
											class="hover:text-blue-700 hover:underline"
										>{tag}</a>
									{/each}
								{/if}
							</p>
						</article>
					{/if}
				{/each}
			</div>
		</section>
	{/each}
</div>
