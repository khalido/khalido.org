<script lang="ts">
	import { resolve } from '$app/paths';
	import type { StreamItem } from '#lib/server/stream.ts';

	interface Props {
		items: StreamItem[];
		hideTag?: string;
		showFilter?: boolean;
		activeFilter?: 'all' | 'posts' | 'notes' | 'books' | 'recipes';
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

	function visibleTags(tags: string[], limit?: number): string[] {
		const list = hideTag ? tags.filter((t) => t !== hideTag) : tags;
		return limit ? list.slice(0, limit) : list;
	}

	const FILTER_LINKS = [
		{ key: 'all' as const, label: 'All', href: resolve('/') },
		{ key: 'posts' as const, label: 'Posts', href: resolve('/posts') },
		{ key: 'notes' as const, label: 'Notes', href: resolve('/notes') },
		{ key: 'books' as const, label: 'Books', href: resolve('/books') },
		{ key: 'recipes' as const, label: 'Recipes', href: resolve('/recipes') }
	];
</script>

<div class="min-w-0 space-y-6">
	{#if showFilter}
		<nav aria-label="Filter stream" class="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs">
			{#each FILTER_LINKS as tab (tab.key)}
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a
					href={tab.href}
					aria-current={activeFilter === tab.key ? 'page' : undefined}
					class={activeFilter === tab.key
						? 'font-semibold text-stone-900 underline decoration-stone-400 underline-offset-4'
						: 'text-stone-400 transition-colors hover:text-stone-800'}
				>
					{tab.label}
				</a>
				<!-- eslint-enable -->
			{/each}
		</nav>
	{/if}

	{#each yearGroups as group (group.year)}
		<section>
			<h2 class="mb-1 border-b border-stone-200 pb-1 font-mono text-xs font-semibold tracking-wider text-stone-400">
				{group.year}
			</h2>
			<div class="divide-y divide-stone-100">
				{#each group.items as item (item.id)}
					{@const rowTags = visibleTags(item.tags, 4)}
					{#if item.drawer === 'notes' && item.html}
						<!-- Simon/Kottke inline aside: dark readable prose, single rule on blockquote only -->
						<article class="py-4 first:pt-2">
							{#if item.hasExplicitTitle}
								<h3 class="mb-1 text-[16px] font-semibold leading-snug text-stone-950">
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
											class="hover:text-pink-600 hover:underline"
										>{tag}</a>
									{/each}
								{/if}
							</p>
						</article>
					{:else if item.drawer === 'notes'}
						<!-- Longer note / code note: readable summary linking to full note -->
						<article class="py-4 first:pt-2">
							<h3 class="text-[16px] font-semibold leading-snug text-stone-950">
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href={item.url} class="hover:text-blue-700 hover:underline">
									{item.title}
								</a>
								<!-- eslint-enable -->
							</h3>
							{#if item.excerpt && item.hasExplicitTitle}
								<p class="mt-1.5 line-clamp-2 text-[15px] leading-[1.6] text-stone-700">{item.excerpt}</p>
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
											class="hover:text-pink-600 hover:underline"
										>{tag}</a>
									{/each}
								{/if}
							</p>
						</article>
					{:else}
						<!-- Posts, tools, books, recipes: headline + dark readable excerpt + single Simon-style meta line -->
						<article class="py-4 first:pt-2">
							<h3
								class="{item.drawer === 'posts'
									? 'text-[18px]'
									: 'text-[16.5px]'} font-semibold leading-snug text-stone-950"
							>
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href={item.url} class="hover:text-blue-700 hover:underline">
									{item.title}
								</a>
								<!-- eslint-enable -->
							</h3>

							{#if item.excerpt}
								<p class="mt-1.5 text-[15px] leading-[1.6] text-stone-700">{item.excerpt}</p>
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
									<span class="text-indigo-700">tool</span>
								{:else if item.drawer === 'books'}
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
											class="hover:text-pink-600 hover:underline"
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
