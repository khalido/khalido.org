<script lang="ts">
	import { resolve } from '$app/paths';
	import type { StreamItem } from '#lib/server/stream.ts';

	interface Props {
		items: StreamItem[];
		hideTag?: string;
	}

	let { items, hideTag }: Props = $props();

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
					{@const rowTags = visibleTags(item.tags, 4)}
					{#if item.drawer === 'notes' && item.html}
						<!-- Compact inline link / aside: quieter than essays, indented with a subtle left rule -->
						<article class="py-2.5 first:pt-1">
							<div class="border-l-2 border-stone-200 pl-3">
								{#if item.hasExplicitTitle}
									<div class="flex items-baseline justify-between gap-3">
										<!-- eslint-disable svelte/no-navigation-without-resolve -->
										<a href={item.url} class="text-sm font-semibold text-stone-900 hover:underline">
											{item.title}
										</a>
										<!-- eslint-enable -->
										{#if item.date}
											<time datetime={item.date} class="shrink-0 font-mono text-[11px] text-stone-400">
												{formatMonthDay(item.date)}
											</time>
										{/if}
									</div>
								{/if}
								<div class="prose prose-aside max-w-none">
									<!-- eslint-disable-next-line svelte/no-at-html-tags -->
									{@html item.html}
								</div>
								<div class="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-[11px] text-stone-400">
									<span class="font-mono uppercase tracking-wide text-amber-700/85">{item.kind}</span>
									{#if item.link && item.linkHost}
										<!-- eslint-disable svelte/no-navigation-without-resolve -->
										<a
											href={item.link}
											target="_blank"
											rel="noopener noreferrer"
											class="font-mono text-stone-500 hover:text-blue-700 hover:underline"
										>
											{item.linkHost} ↗
										</a>
										<!-- eslint-enable -->
									{/if}
									{#if rowTags.length}
										<span class="inline-flex flex-wrap gap-2">
											{#each rowTags as tag (tag)}
												<a href={resolve('/tags/[tag]', { tag })} class="text-pink-600/80 hover:underline">
													{tag}
												</a>
											{/each}
										</span>
									{/if}
									<span class="ml-auto flex items-center gap-2 font-mono">
										{#if !item.hasExplicitTitle && item.date}
											<time datetime={item.date}>{formatMonthDay(item.date)}</time>
										{/if}
										<!-- eslint-disable svelte/no-navigation-without-resolve -->
										<a href={item.url} class="hover:text-stone-700" title="Permalink">#</a>
										<!-- eslint-enable -->
									</span>
								</div>
							</div>
						</article>
					{:else if item.drawer === 'notes'}
						<!-- Longer note / code note: compact 2-line card linking to full note -->
						<article class="py-2.5 first:pt-1">
							<div class="border-l-2 border-stone-200 pl-3">
								<div class="flex items-baseline justify-between gap-3">
									<!-- eslint-disable svelte/no-navigation-without-resolve -->
									<a href={item.url} class="text-[14.5px] font-medium leading-snug text-stone-900 hover:underline">
										{item.title}
									</a>
									<!-- eslint-enable -->
									{#if item.date}
										<time datetime={item.date} class="shrink-0 font-mono text-[11px] text-stone-400">
											{formatMonthDay(item.date)}
										</time>
									{/if}
								</div>
								{#if item.excerpt && item.hasExplicitTitle}
									<p class="mt-0.5 line-clamp-2 text-[13.5px] leading-snug text-stone-600">{item.excerpt}</p>
								{/if}
								<div class="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-[11px] text-stone-400">
									<span class="font-mono uppercase tracking-wide text-amber-700/85">{item.kind}</span>
									{#if item.link && item.linkHost}
										<!-- eslint-disable svelte/no-navigation-without-resolve -->
										<a
											href={item.link}
											target="_blank"
											rel="noopener noreferrer"
											class="font-mono text-stone-500 hover:text-blue-700 hover:underline"
										>
											{item.linkHost} ↗
										</a>
										<!-- eslint-enable -->
									{/if}
									{#if rowTags.length}
										<span class="inline-flex flex-wrap gap-2">
											{#each rowTags as tag (tag)}
												<a href={resolve('/tags/[tag]', { tag })} class="text-pink-600/80 hover:underline">
													{tag}
												</a>
											{/each}
										</span>
									{/if}
								</div>
							</div>
						</article>
					{:else}
						<!-- Posts, tools, books, recipes: headline breathes cleanly on its own row; meta below -->
						<article class="py-3.5 first:pt-1">
							<div class="flex items-baseline justify-between gap-3">
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a
									href={item.url}
									class="{item.drawer === 'posts'
										? 'text-[16.5px] font-semibold leading-snug text-stone-950'
										: 'text-[15.5px] font-semibold leading-snug text-stone-900'} hover:underline"
								>
									{item.title}
								</a>
								<!-- eslint-enable -->
								{#if item.date}
									<time datetime={item.date} class="shrink-0 font-mono text-[11px] text-stone-400">
										{formatMonthDay(item.date)}
									</time>
								{/if}
							</div>

							{#if item.excerpt}
								<p class="mt-1 text-sm leading-relaxed text-stone-600">{item.excerpt}</p>
							{/if}

							{#if item.drawer !== 'posts' || rowTags.length > 0 || typeof item.rating === 'number'}
								<div class="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs">
									{#if item.drawer === 'tools'}
										<span class="font-mono text-[11px] text-indigo-700">tool</span>
									{:else if item.drawer === 'books'}
										<span class="font-mono text-[11px] text-stone-500">
											book{#if item.bookAuthor} · {item.bookAuthor}{/if}
										</span>
									{:else if item.drawer === 'recipes'}
										<span class="font-mono text-[11px] text-stone-500">recipe</span>
									{/if}
									{#if typeof item.rating === 'number'}
										<span class="font-mono text-xs text-amber-600">★{item.rating}</span>
									{/if}
									{#if rowTags.length}
										<span class="inline-flex flex-wrap gap-2">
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
								</div>
							{/if}
						</article>
					{/if}
				{/each}
			</div>
		</section>
	{/each}
</div>
