<script lang="ts">
	import { resolve } from '$app/paths';
	import ContentStream from '#lib/components/ContentStream.svelte';
	import type { StreamItem, StreamPagination } from '#lib/server/stream.ts';

	interface Props {
		items: StreamItem[];
		pagination: StreamPagination;
		topTags: Array<{ tag: string; count: number }>;
	}

	let { items, pagination, topTags }: Props = $props();

	function pageHref(n: number): string {
		return n <= 1 ? resolve('/') : resolve('/page/[page]', { page: String(n) });
	}
</script>

<div class="lg:grid lg:grid-cols-[minmax(0,42rem)_15.5rem] lg:items-start lg:justify-between lg:gap-10">
	<div class="min-w-0">
		<ContentStream {items} showFilter={true} activeFilter="all" />

		{#if pagination.totalPages > 1}
			<nav
				aria-label="Pagination"
				class="mt-7 flex items-center justify-between border-t border-stone-200 pt-4 font-mono text-xs text-stone-500"
			>
				<div>
					{#if pagination.page > 1}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={pageHref(pagination.page - 1)}
							class="text-stone-700 hover:text-stone-950 hover:underline"
						>
							← Newer
						</a>
						<!-- eslint-enable -->
					{:else}
						<span class="text-stone-300">← Newer</span>
					{/if}
				</div>

				<span>Page {pagination.page} of {pagination.totalPages}</span>

				<div>
					{#if pagination.page < pagination.totalPages}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={pageHref(pagination.page + 1)}
							class="text-stone-700 hover:text-stone-950 hover:underline"
						>
							Older →
						</a>
						<!-- eslint-enable -->
					{:else}
						<span class="text-stone-300">Older →</span>
					{/if}
				</div>
			</nav>
		{/if}
	</div>

	<!-- Sticky right rail: all topic tags (primary >= 2 darker, singletons quieter) + sections -->
	<aside class="mt-8 space-y-5 border-t border-stone-200 pt-5 lg:sticky lg:top-[4.75rem] lg:mt-0 lg:border-t-0 lg:pt-0">
		<div>
			<div class="flex items-baseline justify-between">
				<h2 class="text-xs font-semibold uppercase tracking-wider text-stone-400">Tags</h2>
				<a href={resolve('/tags')} class="font-mono text-[11px] text-stone-400 hover:text-stone-700">
					index →
				</a>
			</div>
			<div class="mt-2.5 flex flex-wrap gap-x-2.5 gap-y-1 text-[13px] leading-snug">
				{#each topTags as t (t.tag)}
					<a
						href={resolve('/tags/[tag]', { tag: t.tag })}
						class="{t.count >= 2 ? 'text-stone-700' : 'text-stone-400'} hover:text-pink-600 hover:underline"
					>
						{t.tag}
					</a>
				{/each}
			</div>
		</div>

		<div class="border-t border-stone-100 pt-4 text-sm text-stone-600">
			<div class="mb-1.5 text-xs font-semibold uppercase tracking-wider text-stone-400">Sections</div>
			<div class="flex flex-wrap gap-x-3 gap-y-1">
				<a href={resolve('/recipes')} class="hover:text-stone-950 hover:underline">recipes</a>
				<a href={resolve('/tools')} class="hover:text-stone-950 hover:underline">tools</a>
				<a href={resolve('/books')} class="hover:text-stone-950 hover:underline">books</a>
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a href="/rss.xml" class="hover:text-stone-950 hover:underline">rss</a>
				<!-- eslint-enable -->
			</div>
		</div>
	</aside>
</div>
