<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import MarkdownBody from '#lib/content-kit/MarkdownBody.svelte';
	import type { MarkdownSegment } from '#lib/content-kit/types.ts';
	import { resolveEmbed } from './embeds.ts';
	import TOC, { type TocHeading } from './TOC.svelte';

	interface ArticleMeta {
		slug: string;
		drawer: 'posts' | 'notes' | 'books' | 'recipes';
		sourcePath?: string;
		title: string;
		hasExplicitTitle: boolean;
		date: string;
		updated?: string;
		tags: string[];
		mdUrl: string | null;
		link?: string;
		via?: string;
		viaTitle?: string;
		bookAuthor?: string;
		rating?: number;
	}

	let {
		meta,
		headings = [],
		html = '',
		segments = [],
		children
	}: {
		meta: ArticleMeta;
		headings?: TocHeading[];
		html?: string;
		segments?: MarkdownSegment[];
		children?: Snippet;
	} = $props();

	const hasToc = $derived(headings.filter((h) => h.depth === 2 || h.depth === 3).length >= 2);

	function formatDate(iso: string): string {
		if (!iso) return '';
		const d = new Date(iso + 'T00:00:00Z');
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
	}

	const replyHref = $derived(
		`mailto:ko@khalido.dev?subject=${encodeURIComponent(`Re: ${meta.title}`)}`
	);
</script>

<!-- Note: no items-start on the grid so the right <aside> stretches to full article height and sticky top-6 works -->
<div class={hasToc ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_13rem] lg:gap-10' : ''}>
	<article class="min-w-0 max-w-3xl">
		{#if hasToc}
			<TOC {headings} mode="mobile" />
		{/if}

		<header class="mb-5">
			{#if meta.title}
				<h1 class="text-2xl font-bold tracking-tight text-stone-900">
					{#if meta.link}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={meta.link}
							target="_blank"
							rel="noopener noreferrer"
							class="hover:underline"
						>
							{meta.title} <span class="text-stone-400">↗</span>
						</a>
						<!-- eslint-enable -->
					{:else}
						{meta.title}
					{/if}
				</h1>
			{/if}

			<div class="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-xs text-stone-500">
				{#if meta.date}
					<span>
						posted <time datetime={meta.date} class="text-stone-700">{formatDate(meta.date)}</time>
					</span>
				{/if}
				{#if meta.updated}
					<span>
						updated <time datetime={meta.updated} class="text-stone-700">{formatDate(meta.updated)}</time>
					</span>
				{/if}
				{#if meta.bookAuthor}
					<span>by <span class="font-medium text-stone-700">{meta.bookAuthor}</span></span>
				{/if}
				{#if typeof meta.rating === 'number'}
					<span class="font-mono text-amber-600">★ {meta.rating}/5</span>
				{/if}
				{#if meta.via}
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<span>
						via
						<a href={meta.via} target="_blank" rel="noopener noreferrer" class="underline hover:text-stone-800">
							{meta.viaTitle || meta.via}
						</a>
					</span>
					<!-- eslint-enable -->
				{/if}
				{#if meta.tags.length}
					<span class="text-stone-300">·</span>
					<div class="inline-flex flex-wrap gap-1.5">
						{#each meta.tags as tag (tag)}
							<a
								href={resolve('/tags/[tag]', { tag })}
								class="font-medium text-pink-600 hover:underline"
							>
								#{tag}
							</a>
						{/each}
					</div>
				{/if}
			</div>
		</header>

		<div class="prose max-w-none">
			{#if segments.length > 0 || html}
				<MarkdownBody {segments} {html} {resolveEmbed} sourcePath={meta.sourcePath ?? ''} />
			{/if}
			{#if children}
				{@render children()}
			{/if}
		</div>

		<footer class="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-5 text-xs text-stone-500">
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a href={replyHref} class="text-stone-600 underline decoration-stone-300 underline-offset-4 hover:text-stone-900">
				Reply via email
			</a>
			<!-- eslint-enable -->
			<div class="flex items-center gap-3">
				{#if meta.mdUrl}
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<a href={meta.mdUrl} class="font-mono text-stone-400 hover:text-stone-700">.md</a>
					<!-- eslint-enable -->
				{/if}
				<a href={resolve('/' + meta.drawer as '/posts')} class="hover:text-stone-800">
					all {meta.drawer} →
				</a>
			</div>
		</footer>
	</article>

	{#if hasToc}
		<TOC {headings} mode="desktop" />
	{/if}
</div>
