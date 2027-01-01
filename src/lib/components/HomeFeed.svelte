<script lang="ts">
	import { resolve } from '$app/paths';
	import ContentStream from '#lib/components/ContentStream.svelte';
	import type { StreamItem, StreamPagination } from '#lib/server/stream.ts';

	interface Props {
		items: StreamItem[];
		pagination: StreamPagination;
		topTags: Array<{ tag: string; count: number }>;
		totalTagCount: number;
	}

	let { items, pagination, topTags, totalTagCount }: Props = $props();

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

	<!-- Sticky right rail: quiet colophon + top recurring topics with tabular counts -->
	<aside class="mt-8 space-y-5 border-t border-stone-200 pt-5 lg:sticky lg:top-[4.75rem] lg:mt-0 lg:border-t-0 lg:pt-0">
		<div class="space-y-2">
			<p class="text-[13.5px] leading-relaxed text-stone-600">
				Just a reader, attempting to write.
			</p>
			<div class="flex flex-wrap items-center gap-x-2 font-mono text-[11.5px] text-stone-500">
				<a href={resolve('/about')} class="hover:text-blue-700 hover:underline">about</a>
				<span class="text-stone-300">·</span>
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a href="/rss.xml" class="hover:text-blue-700 hover:underline">rss</a>
				<span class="text-stone-300">·</span>
				<a
					href="https://khalido.dev"
					target="_blank"
					rel="noopener noreferrer"
					class="hover:text-blue-700 hover:underline"
				>
					khalido.dev ↗
				</a>
				<!-- eslint-enable -->
			</div>
		</div>

		<div class="border-t border-stone-100 pt-4">
			<div class="flex items-baseline justify-between">
				<h2 class="text-xs font-semibold uppercase tracking-wider text-stone-400">Topics</h2>
				<a href={resolve('/tags')} class="font-mono text-[11px] text-stone-400 hover:text-blue-700 hover:underline">
					all {totalTagCount} →
				</a>
			</div>
			<ul class="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] leading-snug">
				{#each topTags as t (t.tag)}
					<li class="flex items-baseline justify-between gap-1.5">
						<a
							href={resolve('/tags/[tag]', { tag: t.tag })}
							class="truncate text-stone-700 hover:text-blue-700 hover:underline"
						>
							{t.tag}
						</a>
						<span class="shrink-0 font-mono text-[11px] tabular-nums text-stone-400">{t.count}</span>
					</li>
				{/each}
			</ul>
		</div>
	</aside>
</div>
