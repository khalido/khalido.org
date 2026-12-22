<script lang="ts">
	import { resolve } from '$app/paths';
	import type { StreamItem } from '#lib/server/stream.ts';

	interface Props {
		items: StreamItem[];
		richCount?: number;
		hideTag?: string;
	}

	let { items, richCount = 18, hideTag }: Props = $props();

	const richIds = $derived(new Set(items.slice(0, richCount).map((item) => item.id)));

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

	function visibleTags(tags: string[], limit?: number): string[] {
		const list = hideTag ? tags.filter((t) => t !== hideTag) : tags;
		return limit ? list.slice(0, limit) : list;
	}
</script>

<div class="min-w-0 space-y-7">
	{#each yearGroups as group (group.year)}
		<section>
			<h2 class="mb-2 border-b border-stone-200 pb-1 font-mono text-xs font-semibold tracking-wider text-stone-400">
				{group.year}
			</h2>
			<div class="divide-y divide-stone-100">
				{#each group.items as item (item.id)}
					{@const isRich = richIds.has(item.id)}
					{@const rowTags = visibleTags(item.tags, isRich && item.drawer === 'notes' ? undefined : 3)}
					<article class={isRich ? 'py-2.5 first:pt-1' : 'py-1.5 first:pt-1'}>
						{#if isRich && item.drawer === 'notes' && item.html}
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
								{#if rowTags.length}
									<span class="inline-flex flex-wrap gap-2">
										{#each rowTags as tag (tag)}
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
								{:else if item.drawer === 'books'}
									<span class="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
										book
									</span>
								{:else if item.drawer === 'recipes'}
									<span class="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
										recipe
									</span>
								{/if}
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a
									href={item.url}
									class="{item.drawer === 'posts'
										? isRich
											? 'text-[15.5px] font-semibold text-stone-950'
											: 'text-[14.5px] font-semibold text-stone-900'
										: isRich
											? 'text-[15px] font-medium text-stone-900'
											: 'text-sm font-medium text-stone-800'} hover:underline"
								>
									{item.title}
								</a>
								<!-- eslint-enable -->
								{#if item.drawer === 'notes' && item.link && item.linkHost}
									<!-- eslint-disable svelte/no-navigation-without-resolve -->
									<a
										href={item.link}
										target="_blank"
										rel="noopener noreferrer"
										class="font-mono text-[11px] text-stone-400 hover:text-blue-700 hover:underline"
									>
										{item.linkHost} ↗
									</a>
									<!-- eslint-enable -->
								{/if}
								{#if typeof item.rating === 'number'}
									<span class="font-mono text-xs text-amber-600">★{item.rating}</span>
								{/if}
								{#if rowTags.length}
									<span class="inline-flex flex-wrap gap-2 text-xs">
										{#each rowTags as tag (tag)}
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
							{#if isRich && item.excerpt && item.drawer !== 'notes'}
								<p class="mt-0.5 text-sm leading-snug text-stone-600">{item.excerpt}</p>
							{:else if isRich && item.drawer === 'notes' && item.excerpt && item.hasExplicitTitle}
								<p class="mt-0.5 text-sm leading-snug text-stone-600">{item.excerpt}</p>
							{/if}
						{/if}
					</article>
				{/each}
			</div>
		</section>
	{/each}
</div>
