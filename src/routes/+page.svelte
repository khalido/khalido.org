<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Filter = 'all' | 'posts' | 'notes' | 'books' | 'recipes' | 'tools';
	let query = $state('');
	let filter = $state<Filter>('all');
	let searchInput = $state<HTMLInputElement | null>(null);

	onMount(() => {
		const onKey = (e: KeyboardEvent) => {
			if (
				e.key === '/' &&
				document.activeElement?.tagName !== 'INPUT' &&
				document.activeElement?.tagName !== 'TEXTAREA'
			) {
				e.preventDefault();
				searchInput?.focus();
			} else if (e.key === 'Escape' && document.activeElement === searchInput) {
				query = '';
				searchInput?.blur();
			}
		};
		document.addEventListener('keydown', onKey);
		return () => document.removeEventListener('keydown', onKey);
	});

	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		const terms = q ? q.split(/\s+/) : [];
		return data.items.filter((item) => {
			if (filter !== 'all' && item.drawer !== filter) return false;
			if (!terms.length) return true;
			const haystack = `${item.title} ${item.excerpt} ${item.tags.join(' ')} ${item.bookAuthor ?? ''} ${item.drawer}`.toLowerCase();
			return terms.every((t) => haystack.includes(t));
		});
	});

	const visible = $derived(query.trim() || filter !== 'all' ? filtered : filtered.slice(0, 35));

	function formatShortDate(iso: string): string {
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

	const filters: { id: Filter; label: string }[] = [
		{ id: 'all', label: 'all' },
		{ id: 'posts', label: 'posts' },
		{ id: 'notes', label: 'notes' },
		{ id: 'books', label: 'books' },
		{ id: 'recipes', label: 'recipes' },
		{ id: 'tools', label: 'tools' }
	];
</script>

<svelte:head>
	<title>khalido.org</title>
</svelte:head>

<div class="lg:grid lg:grid-cols-[minmax(0,1fr)_14rem] lg:items-start lg:gap-10">
	<div class="min-w-0 space-y-6">
		<!-- Top search / filter bar -->
		<div class="space-y-2.5">
			<div class="relative">
				<input
					bind:this={searchInput}
					bind:value={query}
					type="search"
					placeholder="Search posts, notes, books, recipes, tools…  (press /)"
					aria-label="Search site"
					class="w-full rounded-lg border border-stone-200 bg-stone-50/60 px-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-400 focus:bg-white focus:outline-none"
				/>
				{#if query}
					<button
						type="button"
						onclick={() => (query = '')}
						class="absolute top-1/2 right-2.5 -translate-y-1/2 rounded px-1.5 py-0.5 text-xs text-stone-400 hover:text-stone-700"
					>
						clear
					</button>
				{/if}
			</div>

			<div class="flex flex-wrap items-center gap-1.5">
				{#each filters as f (f.id)}
					<button
						type="button"
						onclick={() => (filter = f.id)}
						class="rounded-md px-2.5 py-1 text-xs transition-colors {filter === f.id
							? 'bg-stone-900 font-medium text-white'
							: 'bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900'}"
					>
						{f.label}
					</button>
				{/each}
				{#if query.trim() || filter !== 'all'}
					<span class="ml-auto text-xs text-stone-400">{filtered.length} matches</span>
				{/if}
			</div>
		</div>

		<!-- Unified stream -->
		<div class="divide-y divide-stone-100">
			{#each visible as item (item.id)}
				<article class="py-4 first:pt-1">
					{#if item.drawer === 'notes' && item.html}
						<div class="flex flex-wrap items-baseline gap-x-2 text-xs text-stone-400">
							<span class="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">
								{item.kind}
							</span>
							{#if item.date}<time datetime={item.date}>{formatShortDate(item.date)}</time>{/if}
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a href={item.url} class="ml-auto font-mono hover:text-stone-700" title="Permalink">#</a>
							<!-- eslint-enable -->
						</div>
						<div class="prose prose-sm mt-1.5 max-w-none">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							{@html item.html}
						</div>
					{:else if item.drawer === 'tools'}
						<div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
							<span class="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
								tool
							</span>
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a href={item.url} class="font-semibold text-stone-900 hover:underline">
								{item.title}
							</a>
							<!-- eslint-enable -->
							{#if item.date}
								<time datetime={item.date} class="ml-auto text-xs text-stone-400">
									{formatShortDate(item.date)}
								</time>
							{/if}
						</div>
						<p class="mt-1 text-sm text-stone-600">{item.excerpt}</p>
					{:else}
						<div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a href={item.url} class="text-base font-semibold text-stone-900 hover:underline">
								{item.title}
							</a>
							<!-- eslint-enable -->
							{#if item.drawer !== 'posts'}
								<span class="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-500">
									{item.drawer === 'books' ? 'book' : 'recipe'}
								</span>
							{/if}
							{#if typeof item.rating === 'number'}
								<span class="font-mono text-xs text-amber-600">★ {item.rating}/5</span>
							{/if}
							{#if item.date}
								<time datetime={item.date} class="ml-auto text-xs text-stone-400">
									{formatShortDate(item.date)}
								</time>
							{/if}
						</div>
						{#if item.excerpt}
							<p class="mt-1 text-sm leading-relaxed text-stone-600">{item.excerpt}</p>
						{/if}
					{/if}

					{#if item.tags.length}
						<div class="mt-2 flex flex-wrap gap-1.5">
							{#each item.tags as tag (tag)}
								<a
									href={resolve('/tags/[tag]', { tag })}
									class="text-xs text-pink-600/90 hover:underline"
								>
									#{tag}
								</a>
							{/each}
						</div>
					{/if}
				</article>
			{:else}
				<p class="py-10 text-center text-sm text-stone-500">No matches for "{query}".</p>
			{/each}
		</div>

		{#if !query.trim() && filter === 'all' && data.items.length > visible.length}
			<div class="pt-2 text-xs text-stone-500">
				Showing latest {visible.length} of {data.items.length} items — browse complete unpaginated indexes in
				<a href={resolve('/posts')} class="underline hover:text-stone-900">posts</a>,
				<a href={resolve('/books')} class="underline hover:text-stone-900">books</a>,
				<a href={resolve('/recipes')} class="underline hover:text-stone-900">recipes</a>, or
				<a href={resolve('/tools')} class="underline hover:text-stone-900">tools</a>.
			</div>
		{/if}
	</div>

	<!-- Quiet sidebar -->
	<aside class="mt-10 space-y-8 border-t border-stone-200 pt-6 lg:mt-0 lg:border-t-0 lg:pt-0">
		<div>
			<h2 class="text-xs font-semibold uppercase tracking-wider text-stone-400">Drawers</h2>
			<ul class="mt-2.5 space-y-1.5 text-sm">
				<li class="flex justify-between">
					<a href={resolve('/posts')} class="text-stone-700 hover:text-stone-900 hover:underline">Posts</a>
					<span class="font-mono text-xs text-stone-400">{data.counts.posts}</span>
				</li>
				<li class="flex justify-between">
					<a href={resolve('/notes')} class="text-stone-700 hover:text-stone-900 hover:underline">Notes &amp; links</a>
					<span class="font-mono text-xs text-stone-400">{data.counts.notes}</span>
				</li>
				<li class="flex justify-between">
					<a href={resolve('/books')} class="text-stone-700 hover:text-stone-900 hover:underline">Books</a>
					<span class="font-mono text-xs text-stone-400">{data.counts.books}</span>
				</li>
				<li class="flex justify-between">
					<a href={resolve('/recipes')} class="text-stone-700 hover:text-stone-900 hover:underline">Recipes</a>
					<span class="font-mono text-xs text-stone-400">{data.counts.recipes}</span>
				</li>
				<li class="flex justify-between">
					<a href={resolve('/tools')} class="text-stone-700 hover:text-stone-900 hover:underline">Tools</a>
					<span class="font-mono text-xs text-stone-400">{data.counts.tools}</span>
				</li>
				<li class="flex justify-between">
					<a href={resolve('/data/oil')} class="text-stone-700 hover:text-stone-900 hover:underline">Data stories</a>
					<span class="font-mono text-xs text-stone-400">1</span>
				</li>
			</ul>
		</div>

		<div>
			<div class="flex items-baseline justify-between">
				<h2 class="text-xs font-semibold uppercase tracking-wider text-stone-400">Tags</h2>
				<a href={resolve('/tags')} class="text-xs text-stone-400 hover:text-stone-700">all →</a>
			</div>
			<div class="mt-2.5 flex flex-wrap gap-x-2.5 gap-y-1.5 text-xs">
				{#each data.topTags as t (t.tag)}
					<a
						href={resolve('/tags/[tag]', { tag: t.tag })}
						class="text-stone-600 hover:text-pink-600 hover:underline"
					>
						{t.tag}<span class="ml-0.5 text-[10px] text-stone-400">{t.count}</span>
					</a>
				{/each}
			</div>
		</div>
	</aside>
</div>
