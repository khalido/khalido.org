<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		loadSearchEngine,
		parseSearchQuery,
		runSearch,
		toggleTagInQuery,
		type SearchDrawer,
		type SearchTag,
		type SnippetPart
	} from '#lib/search.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Filter = 'all' | SearchDrawer;
	let query = $state('');
	let filter = $state<Filter>('all');
	let searchInput = $state<HTMLInputElement | null>(null);
	let engine = $state.raw<Awaited<ReturnType<typeof loadSearchEngine>> | null>(null);
	let loadingIndex = $state(false);

	async function warmSearch() {
		if (engine || loadingIndex) return;
		loadingIndex = true;
		try {
			engine = await loadSearchEngine();
		} catch (err) {
			console.error('Failed to load search index:', err);
		} finally {
			loadingIndex = false;
		}
	}

	onMount(() => {
		const initialQ = new URLSearchParams(window.location.search).get('q');
		if (initialQ) {
			query = initialQ;
			void warmSearch();
		}
	});

	function handleDocumentKeydown(e: KeyboardEvent) {
		if (
			e.key === '/' &&
			document.activeElement?.tagName !== 'INPUT' &&
			document.activeElement?.tagName !== 'TEXTAREA'
		) {
			e.preventDefault();
			searchInput?.focus();
			void warmSearch();
		} else if (e.key === 'Escape' && document.activeElement === searchInput) {
			query = '';
			searchInput?.blur();
		}
	}

	// Sync `?q=` query param into the URL so filtered searches survive reload & can be shared
	$effect(() => {
		const q = query.trim();
		const url = new URL(window.location.href);
		const current = url.searchParams.get('q') ?? '';
		if (q === current) return;
		if (q) url.searchParams.set('q', q);
		else url.searchParams.delete('q');
		window.history.replaceState(window.history.state, '', url);
	});

	$effect(() => {
		if (query.trim() && !engine && !loadingIndex) {
			void warmSearch();
		}
	});

	const itemById = $derived(new Map(data.items.map((item) => [item.id, item])));

	interface DisplayEntry {
		item: (typeof data.items)[number];
		snippet: SnippetPart[] | null;
	}

	const searchState = $derived.by<{
		entries: DisplayEntry[];
		activeTags: string[];
		suggestedTags: SearchTag[];
	}>(() => {
		const trimmed = query.trim();
		if (!trimmed) {
			const base = data.items.filter((item) => filter === 'all' || item.drawer === filter);
			return {
				entries: base.map((item) => ({ item, snippet: null })),
				activeTags: [],
				suggestedTags: []
			};
		}

		// Once full-text Fuse 7.6 index is ready, use TF-IDF fuzzy TokenSearch + smart #tag filtering
		if (engine) {
			const res = runSearch(engine, query, filter, 80);
			const entries: DisplayEntry[] = [];
			for (const hit of res.hits) {
				const item = itemById.get(hit.doc.id);
				if (item) entries.push({ item, snippet: hit.snippet });
			}
			return {
				entries,
				activeTags: res.parsed.tagFilters,
				suggestedTags: res.suggestedTags
			};
		}

		// Instant fallback while `/search-index.json` fetches (~20ms)
		const parsed = parseSearchQuery(query);
		const terms = parsed.text ? parsed.text.toLowerCase().split(/\s+/) : [];
		const matched = data.items.filter((item) => {
			if (filter !== 'all' && item.drawer !== filter) return false;
			if (parsed.tagFilters.length) {
				const tags = new Set(item.tags.map((t) => t.toLowerCase()));
				if (!parsed.tagFilters.every((t) => tags.has(t))) return false;
			}
			if (!terms.length) return true;
			const haystack = `${item.title} ${item.excerpt} ${item.tags.join(' ')} ${item.bookAuthor ?? ''} ${item.drawer}`.toLowerCase();
			return terms.every((t) => haystack.includes(t));
		});
		return {
			entries: matched.map((item) => ({ item, snippet: null })),
			activeTags: parsed.tagFilters,
			suggestedTags: []
		};
	});

	const visible = $derived(
		query.trim() || filter !== 'all' ? searchState.entries : searchState.entries.slice(0, 40)
	);

	function applyTag(tag: string) {
		query = toggleTagInQuery(query, tag);
		searchInput?.focus();
		void warmSearch();
	}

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

<svelte:document onkeydown={handleDocumentKeydown} />

<svelte:head>
	<title>khalido.org</title>
	<meta name="description" content="Khalid Omar's personal blog — posts, notes, books, recipes, and interactive browser tools." />
</svelte:head>

<div class="lg:grid lg:grid-cols-[minmax(0,1fr)_13rem] lg:items-start lg:gap-9">
	<div class="min-w-0 space-y-4">
		<!-- Compact full-text fuzzy + #tag search bar -->
		<div class="space-y-2">
			<div class="flex flex-wrap items-center gap-2">
				<div class="relative min-w-[220px] flex-1">
					<input
						bind:this={searchInput}
						bind:value={query}
						onfocus={() => void warmSearch()}
						type="search"
						placeholder="Search posts, body text, or #tag… (/)"
						aria-label="Search site"
						class="w-full rounded-md border border-stone-200 bg-stone-50/70 px-3 py-1.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-400 focus:bg-white focus:outline-none"
					/>
				</div>

				<div class="flex flex-wrap items-center gap-1">
					{#each filters as f (f.id)}
						<button
							type="button"
							onclick={() => (filter = f.id)}
							class="rounded px-2 py-1 text-xs transition-colors {filter === f.id
								? 'bg-stone-800 font-medium text-white'
								: 'bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900'}"
						>
							{f.label}
						</button>
					{/each}
				</div>
			</div>

			<!-- Active #tag filters + fuzzy tag suggestions -->
			{#if searchState.activeTags.length > 0 || searchState.suggestedTags.length > 0}
				<div class="flex flex-wrap items-center gap-1.5 text-xs">
					{#each searchState.activeTags as tag (tag)}
						<button
							type="button"
							onclick={() => applyTag(tag)}
							class="inline-flex items-center gap-1 rounded-full bg-pink-600 px-2 py-0.5 font-mono text-[11px] font-medium text-white hover:bg-pink-700"
							title="Remove #{tag} filter"
						>
							#{tag} <span aria-hidden="true">×</span>
						</button>
					{/each}
					{#if searchState.suggestedTags.length > 0}
						<span class="text-[11px] text-stone-400">Tags:</span>
						{#each searchState.suggestedTags as t (t.tag)}
							<button
								type="button"
								onclick={() => applyTag(t.tag)}
								class="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 font-mono text-[11px] text-stone-700 hover:border-pink-300 hover:bg-pink-50 hover:text-pink-700"
							>
								#{t.tag}<span class="text-[10px] text-stone-400">{t.count}</span>
							</button>
						{/each}
					{/if}
				</div>
			{/if}
		</div>

		{#if query.trim() || filter !== 'all'}
			<div class="flex items-center gap-2 text-xs text-stone-400">
				<span>
					{searchState.entries.length} {searchState.entries.length === 1 ? 'match' : 'matches'}
					{#if query.trim()}
						for “{query.trim()}”
					{/if}
				</span>
				{#if loadingIndex}
					<span class="font-mono text-[10px] text-stone-400">loading full-text index…</span>
				{/if}
			</div>
		{/if}

		<!-- Dense unified stream: title + inline tags + right-aligned date -->
		<div class="divide-y divide-stone-100">
			{#each visible as { item, snippet } (item.id)}
				<article class="py-2.5 first:pt-0.5">
					{#if item.drawer === 'notes' && item.html && !snippet}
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
							{#if item.tags.length}
								<span class="inline-flex flex-wrap gap-1.5">
									{#each item.tags as tag (tag)}
										<a href={resolve('/tags/[tag]', { tag })} class="text-pink-600/90 hover:underline">
											#{tag}
										</a>
									{/each}
								</span>
							{/if}
							<span class="ml-auto flex items-center gap-2">
								{#if item.date}<time datetime={item.date}>{formatShortDate(item.date)}</time>{/if}
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href={item.url} class="font-mono hover:text-stone-700" title="Permalink">#</a>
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
							{/if}
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a href={item.url} class="text-[15px] font-semibold text-stone-900 hover:underline">
								{item.title}
							</a>
							<!-- eslint-enable -->
							{#if typeof item.rating === 'number'}
								<span class="font-mono text-xs text-amber-600">★{item.rating}</span>
							{/if}
							{#if item.tags.length}
								<span class="inline-flex flex-wrap gap-1.5 text-xs">
									{#each item.tags.slice(0, 3) as tag (tag)}
										<a
											href={resolve('/tags/[tag]', { tag })}
											class="text-pink-600/85 hover:underline"
										>
											#{tag}
										</a>
									{/each}
								</span>
							{/if}
							{#if item.date}
								<time datetime={item.date} class="ml-auto shrink-0 text-xs text-stone-400">
									{formatShortDate(item.date)}
								</time>
							{/if}
						</div>
						{#if snippet && snippet.length > 0}
							<p class="mt-0.5 text-sm leading-snug text-stone-600">
								{#each snippet as part, idx (idx)}
									{#if part.mark}
										<mark class="rounded-xs bg-yellow-200/85 px-0.5 text-stone-950">{part.text}</mark>
									{:else}
										{part.text}
									{/if}
								{/each}
							</p>
						{:else if item.excerpt}
							<p class="mt-0.5 text-sm leading-snug text-stone-600">{item.excerpt}</p>
						{/if}
					{/if}
				</article>
			{:else}
				<p class="py-8 text-center text-sm text-stone-500">No matches for “{query}”.</p>
			{/each}
		</div>

		{#if !query.trim() && filter === 'all' && data.items.length > visible.length}
			<div class="pt-2 text-xs text-stone-500">
				Showing latest {visible.length} of {data.items.length} — full archives:
				<a href={resolve('/posts')} class="underline hover:text-stone-900">posts</a>,
				<a href={resolve('/books')} class="underline hover:text-stone-900">books</a>,
				<a href={resolve('/recipes')} class="underline hover:text-stone-900">recipes</a>,
				<a href={resolve('/tools')} class="underline hover:text-stone-900">tools</a>.
			</div>
		{/if}
	</div>

	<!-- Compact sidebar -->
	<aside class="mt-8 space-y-6 border-t border-stone-200 pt-5 lg:mt-0 lg:border-t-0 lg:pt-0">
		<div>
			<div class="flex items-baseline justify-between">
				<h2 class="text-xs font-semibold uppercase tracking-wider text-stone-400">Tags</h2>
				<a href={resolve('/tags')} class="text-xs text-stone-400 hover:text-stone-700">all →</a>
			</div>
			<div class="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-xs">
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

		<div class="border-t border-stone-100 pt-4 text-xs text-stone-500">
			<div class="mb-1.5 font-semibold uppercase tracking-wider text-stone-400">Sections</div>
			<div class="flex flex-wrap gap-x-3 gap-y-1">
				<a href={resolve('/posts')} class="hover:text-stone-900 hover:underline">posts ({data.counts.posts})</a>
				<a href={resolve('/notes')} class="hover:text-stone-900 hover:underline">notes ({data.counts.notes})</a>
				<a href={resolve('/books')} class="hover:text-stone-900 hover:underline">books ({data.counts.books})</a>
				<a href={resolve('/recipes')} class="hover:text-stone-900 hover:underline">recipes ({data.counts.recipes})</a>
				<a href={resolve('/tools')} class="hover:text-stone-900 hover:underline">tools ({data.counts.tools})</a>
			</div>
		</div>
	</aside>
</div>
