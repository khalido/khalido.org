<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { TOOLS } from '#lib/tools.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const fullWidth = $derived.by(() => {
		const p = page.url.pathname;
		if (!p.startsWith('/tools/')) return false;
		const slug = p.slice('/tools/'.length).replace(/\/.*$/, '');
		return Boolean(TOOLS.find((t) => t.slug === slug)?.fullWidth);
	});

	const navItems = [
		{ href: resolve('/posts'), label: 'posts', prefix: '/posts' },
		{ href: resolve('/notes'), label: 'notes', prefix: '/notes' },
		{ href: resolve('/books'), label: 'books', prefix: '/books' },
		{ href: resolve('/recipes'), label: 'recipes', prefix: '/recipes' },
		{ href: resolve('/tools'), label: 'tools', prefix: '/tools' },
		{ href: resolve('/tags'), label: 'tags', prefix: '/tags' },
		{ href: resolve('/about'), label: 'about', prefix: '/about' }
	];
</script>

<svelte:head>
	<title>khalido.org</title>
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
	<link rel="alternate" type="application/rss+xml" title="khalido.org" href="/rss.xml" />
</svelte:head>

<div class="min-h-screen flex flex-col">
	<div class="bg-amber-50/90 border-b border-amber-200/70">
		<div class={fullWidth ? 'px-4 sm:px-6' : 'mx-auto max-w-5xl px-4 sm:px-6 lg:px-8'}>
			<header class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 py-3">
				<a
					href={resolve('/')}
					class="font-mono text-lg font-extrabold tracking-wider text-stone-800 hover:text-stone-600"
				>
					khalido.org
				</a>
				<nav class="flex flex-wrap gap-x-4 gap-y-1 text-sm">
					{#each navItems as item (item.prefix)}
						{@const active = page.url.pathname === item.prefix || page.url.pathname.startsWith(item.prefix + '/')}
						<a
							href={item.href}
							class="transition-colors {active
								? 'font-medium text-stone-900'
								: 'text-stone-500 hover:text-stone-900'}"
						>
							{item.label}
						</a>
					{/each}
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
			<main class="flex-1 py-7">
				{@render children()}
			</main>

			<footer class="mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 py-6 text-xs text-stone-500">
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
