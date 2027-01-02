<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import SearchModal from '#lib/components/SearchModal.svelte';
	import { SITE_URL } from '#lib/text-utils.ts';
	import { TOOLS } from '#lib/tools.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	let searchOpen = $state(false);

	const fullWidth = $derived.by(() => {
		const p = page.url.pathname;
		if (!p.startsWith('/tools/')) return false;
		const slug = p.slice('/tools/'.length).replace(/\/.*$/, '');
		return Boolean(TOOLS.find((t) => t.slug === slug)?.fullWidth);
	});

	const canonicalUrl = $derived(SITE_URL + page.url.pathname);

	const navItems = [
		{ href: resolve('/about'), label: 'about', prefix: '/about' },
		{ href: resolve('/tags'), label: 'tags', prefix: '/tags' },
		{ href: resolve('/tools'), label: 'tools', prefix: '/tools' }
	];
</script>

<svelte:head>
	<title>khalido.org</title>
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
	<link
		rel="preload"
		href="/fonts/PaperMono-Variable.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous"
	/>
	<link
		rel="preload"
		href="/fonts/SourceSerif4-Variable-Latin.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous"
	/>
	<link rel="canonical" href={canonicalUrl} />
	<link rel="alternate" type="application/rss+xml" title="khalido.org (All)" href="/rss.xml" />
	<link rel="alternate" type="application/rss+xml" title="khalido.org (Posts)" href="/rss/posts.xml" />
	<meta property="og:site_name" content="khalido.org" />
	<meta name="twitter:card" content="summary" />
</svelte:head>

<div class="flex min-h-screen flex-col">
	<div
		class={fullWidth
			? 'border-b border-yellow-200/80 bg-yellow-100'
			: 'sticky top-0 z-40 border-b border-yellow-200/80 bg-yellow-100/95 backdrop-blur-xs'}
	>
		<div class={fullWidth ? 'px-4 sm:px-6' : 'mx-auto max-w-5xl px-4 sm:px-6 lg:px-8'}>
			<header class="flex h-13 items-center justify-between gap-3">
				<a
					href={resolve('/')}
					class="font-mono text-lg font-extrabold tracking-wider text-stone-900 hover:text-stone-600 sm:text-xl"
				>
					khalido.org
				</a>
				<nav class="flex items-center gap-3 text-sm text-stone-600 sm:gap-4">
					{#each navItems as item (item.prefix)}
						{const active = $derived(
							page.url.pathname === item.prefix || page.url.pathname.startsWith(item.prefix + '/')
						)}
						<a
							href={item.href}
							class={active ? 'font-medium text-stone-950' : 'hover:text-stone-950'}
						>
							{item.label}
						</a>
					{/each}
					<button
						type="button"
						onclick={() => (searchOpen = true)}
						aria-label="Search site"
						class="inline-flex items-center gap-1.5 rounded border border-yellow-300/90 bg-yellow-50/80 px-2 py-0.5 font-mono text-xs text-stone-700 transition-colors hover:border-stone-400 hover:bg-white hover:text-stone-950"
					>
						<span>search</span>
						<kbd class="hidden text-[10px] text-stone-400 sm:inline">⌘K</kbd>
					</button>
				</nav>
			</header>
		</div>
	</div>

	{#if fullWidth}
		<main class="flex-1">
			{@render children()}
		</main>
	{:else}
		<div class="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 sm:px-6 lg:px-8">
			<main class="min-w-0 flex-1 py-6">
				{@render children()}
			</main>

			<footer class="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 py-5 text-xs text-stone-500">
				<span>khalido.org — written by hand</span>
				<div class="flex flex-wrap gap-4">
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<a href="/rss.xml" class="hover:text-stone-800">RSS</a>
					<a href="/llms.txt" class="font-mono hover:text-stone-800">llms.txt</a>
					<a href="https://khalido.dev" target="_blank" rel="noopener noreferrer" class="hover:text-stone-800">khalido.dev ↗</a>
					<!-- eslint-enable -->
				</div>
			</footer>
		</div>
	{/if}
</div>

<SearchModal bind:open={searchOpen} />
