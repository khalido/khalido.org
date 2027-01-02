<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import MarkdownBody from '#lib/content-kit/MarkdownBody.svelte';
	import type { MarkdownSegment } from '#lib/content-kit/types.ts';
	import { SITE_URL } from '#lib/text-utils.ts';
	import { resolveEmbed } from './embeds.ts';
	import Sidenotes from './Sidenotes.svelte';
	import TOC, { type TocHeading } from './TOC.svelte';

	interface ArticleMeta {
		slug: string;
		drawer: 'posts' | 'notes' | 'books' | 'recipes';
		sourcePath?: string;
		title: string;
		hasExplicitTitle: boolean;
		date: string;
		updated?: string;
		summary?: string;
		excerpt?: string;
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
		sidenotes = false,
		hideMobileToc = false,
		children
	}: {
		meta: ArticleMeta;
		headings?: TocHeading[];
		html?: string;
		segments?: MarkdownSegment[];
		sidenotes?: boolean;
		hideMobileToc?: boolean;
		children?: Snippet;
	} = $props();

	let articleEl = $state<HTMLElement | null>(null);
	const hasToc = $derived(headings.filter((h) => h.depth === 2 || h.depth === 3).length >= 2);
	const hasFootnotes = $derived(
		sidenotes ||
			html.includes('data-footnotes') ||
			segments.some((s) => s.type === 'html' && s.html.includes('data-footnotes'))
	);

	const gridClass = $derived.by(() => {
		if (hasFootnotes && hasToc) {
			return 'lg:grid lg:grid-cols-[minmax(0,42rem)_15.5rem] lg:justify-between lg:gap-10 xl:w-[calc(100%+10rem)] xl:-ml-24 xl:grid-cols-[10rem_minmax(0,42rem)_15.5rem] xl:gap-8 2xl:w-[calc(100%+12rem)] 2xl:-ml-48 2xl:grid-cols-[10rem_minmax(0,42rem)_15.5rem] 2xl:gap-8';
		}
		if (hasFootnotes) {
			return 'lg:grid lg:grid-cols-[minmax(0,42rem)_15.5rem] lg:justify-between lg:gap-10';
		}
		if (hasToc) {
			return 'lg:grid lg:grid-cols-[minmax(0,42rem)_15.5rem] lg:justify-between lg:gap-10';
		}
		return '';
	});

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

	const description = $derived(meta.summary || meta.excerpt || '');
	const canonicalUrl = $derived(SITE_URL + page.url.pathname);

	const attachCodeCopy: Attachment<HTMLElement> = (root) => {
		// Track content changes so buttons attach after client navigations too
		void html;
		void segments;

		const timers: number[] = [];
		const added: HTMLButtonElement[] = [];

		for (const pre of root.querySelectorAll<HTMLPreElement>('pre.shiki:not([data-language="ai"])')) {
			if (pre.querySelector('.code-copy-btn')) continue;
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'code-copy-btn';
			btn.textContent = 'Copy';
			btn.setAttribute('aria-label', 'Copy code');
			btn.addEventListener('click', async () => {
				const codeText = pre.querySelector('code')?.textContent ?? '';
				if (!codeText) return;
				try {
					await navigator.clipboard.writeText(codeText);
					btn.textContent = 'Copied';
					btn.dataset.copied = 'true';
					const id = window.setTimeout(() => {
						btn.textContent = 'Copy';
						delete btn.dataset.copied;
					}, 1500);
					timers.push(id);
				} catch {
					btn.textContent = 'Failed';
					const id = window.setTimeout(() => {
						btn.textContent = 'Copy';
					}, 1500);
					timers.push(id);
				}
			});
			pre.appendChild(btn);
			added.push(btn);
		}

		return () => {
			for (const id of timers) window.clearTimeout(id);
			for (const btn of added) btn.remove();
		};
	};
</script>

<svelte:head>
	{#if description}
		<meta name="description" content={description} />
		<meta property="og:description" content={description} />
		<meta name="twitter:description" content={description} />
	{/if}
	<meta property="og:type" content="article" />
	<meta property="og:title" content={meta.title} />
	<meta property="og:url" content={canonicalUrl} />
	<meta name="twitter:title" content={meta.title} />
	{#if meta.date}
		<meta property="article:published_time" content={meta.date} />
	{/if}
	{#if meta.updated}
		<meta property="article:modified_time" content={meta.updated} />
	{/if}
</svelte:head>

<!-- Note: no items-start on the grid so side rails stretch to full article height and sticky top-6 works -->
<div class={gridClass}>
	{#if hasFootnotes && hasToc}
		<TOC {headings} mode="desktop" breakpoint="xl" />
	{/if}

	<article bind:this={articleEl} class="min-w-0 max-w-2xl {hasFootnotes ? 'has-sidenotes' : ''}">
		{#if hasToc && !hideMobileToc}
			<TOC {headings} mode="mobile" breakpoint={hasFootnotes ? 'xl' : 'lg'} />
		{/if}

		<header class="mb-5">
			{#if meta.title}
				<h1 class="font-serif text-[1.75rem] font-semibold leading-snug tracking-tight text-stone-900 sm:text-[1.95rem]">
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
					<span class="text-stone-300">/</span>
					<div class="inline-flex flex-wrap gap-1.5 font-mono">
						{#each meta.tags as tag, ti (tag)}
							{#if ti > 0}<span class="text-stone-300">,</span>{/if}<a
								href={resolve('/tags/[tag]', { tag })}
								class="text-stone-500 hover:text-blue-700 hover:underline"
							>
								{tag}
							</a>
						{/each}
					</div>
				{/if}
			</div>
		</header>

		<div class="prose max-w-none" {@attach attachCodeCopy}>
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

	{#if hasFootnotes}
		<Sidenotes {articleEl} />
	{:else if hasToc}
		<TOC {headings} mode="desktop" />
	{/if}
</div>
