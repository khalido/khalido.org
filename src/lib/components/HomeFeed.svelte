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
		<ContentStream {items} />

		{#if pagination.totalPages > 1}
			<nav
				aria-label="Pagination"
				class="mt-8 flex items-center justify-between border-t border-stone-200 pt-5 text-sm"
			>
				<div>
					{#if pagination.page > 1}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={pageHref(pagination.page - 1)}
							class="font-medium text-stone-700 hover:text-stone-950 hover:underline"
						>
							← Newer
						</a>
						<!-- eslint-enable -->
					{/if}
				</div>

				<div class="flex items-center gap-1.5 font-mono text-xs text-stone-500">
					{#each Array.from({ length: pagination.totalPages }, (_, i) => i + 1) as p (p)}
						{#if p === pagination.page}
							<span class="rounded bg-stone-900 px-2 py-0.5 font-medium text-white">{p}</span>
						{:else}
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a
								href={pageHref(p)}
								class="rounded px-2 py-0.5 text-stone-600 hover:bg-stone-100 hover:text-stone-950"
							>
								{p}
							</a>
							<!-- eslint-enable -->
						{/if}
					{/each}
				</div>

				<div>
					{#if pagination.page < pagination.totalPages}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={pageHref(pagination.page + 1)}
							class="font-medium text-stone-700 hover:text-stone-950 hover:underline"
						>
							Older →
						</a>
						<!-- eslint-enable -->
					{/if}
				</div>
			</nav>
		{/if}
	</div>

	<!-- Clean sidebar: readable tags + quiet archive links -->
	<aside class="mt-8 space-y-6 border-t border-stone-200 pt-5 lg:sticky lg:top-6 lg:mt-0 lg:border-t-0 lg:pt-0">
		<div>
			<div class="flex items-baseline justify-between">
				<h2 class="text-xs font-semibold uppercase tracking-wider text-stone-400">Tags</h2>
				<a href={resolve('/tags')} class="text-xs text-stone-400 hover:text-stone-700">all →</a>
			</div>
			<div class="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5 text-sm">
				{#each topTags as t (t.tag)}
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
