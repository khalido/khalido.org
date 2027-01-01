<script lang="ts">
	import { onMount } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		loadSearchEngine,
		runSearch,
		toggleTagInQuery,
		type SearchDrawer
	} from '#lib/search.ts';

	type Scope = 'all' | SearchDrawer;

	const SCOPES: Array<{ id: Scope; label: string }> = [
		{ id: 'all', label: 'All' },
		{ id: 'posts', label: 'Posts' },
		{ id: 'notes', label: 'Notes' },
		{ id: 'books', label: 'Books' },
		{ id: 'recipes', label: 'Recipes' },
		{ id: 'tools', label: 'Tools' }
	];

	let {
		open = $bindable(false)
	}: {
		open?: boolean;
	} = $props();

	let query = $state('');
	let scopeOverride = $state<Scope | null>(null);
	let selectedIdx = $state(0);
	let inputNode: HTMLInputElement | null = null;
	let listNode: HTMLElement | null = null;
	let previousFocus: HTMLElement | null = null;
	let wasOpen = false;
	let engine = $state.raw<Awaited<ReturnType<typeof loadSearchEngine>> | null>(null);
	let loading = $state(false);
	let loadError = $state<string | null>(null);

	function inferContextFromPath(pathname: string): { scope: Scope; tag: string | null } {
		if (pathname === '/posts' || pathname.startsWith('/posts/')) return { scope: 'posts', tag: null };
		if (pathname === '/notes' || pathname.startsWith('/notes/')) return { scope: 'notes', tag: null };
		if (pathname === '/books' || pathname.startsWith('/books/')) return { scope: 'books', tag: null };
		if (pathname === '/recipes' || pathname.startsWith('/recipes/')) return { scope: 'recipes', tag: null };
		if (pathname === '/tools' || pathname.startsWith('/tools/')) return { scope: 'tools', tag: null };
		const tagMatch = pathname.match(/^\/tags\/([^/]+)$/);
		if (tagMatch) return { scope: 'all', tag: decodeURIComponent(tagMatch[1]) };
		return { scope: 'all', tag: null };
	}

	const routeContext = $derived(inferContextFromPath(page.url.pathname));
	const scope = $derived<Scope>(scopeOverride ?? routeContext.scope);

	async function ensureEngine(force = false) {
		if ((engine && !force) || loading) return;
		loading = true;
		loadError = null;
		try {
			engine = await loadSearchEngine();
		} catch (err) {
			loadError = err instanceof Error ? err.message : 'Could not load search index.';
			console.error('Search index load failed:', err);
		} finally {
			loading = false;
		}
	}

	// Keep header-button clicks and keyboard shortcuts (⌘K / /) on the exact same open/close path
	$effect(() => {
		if (open && !wasOpen) {
			wasOpen = true;
			previousFocus =
				document.activeElement instanceof HTMLElement ? document.activeElement : null;
			scopeOverride = null;
			selectedIdx = 0;
			if (!query && routeContext.tag) {
				query = `#${routeContext.tag} `;
			}
		} else if (!open && wasOpen) {
			wasOpen = false;
			query = '';
			scopeOverride = null;
			selectedIdx = 0;
			const target = previousFocus;
			previousFocus = null;
			if (target?.isConnected) target.focus();
		}
	});

	const attachInput: Attachment<HTMLInputElement> = (node) => {
		inputNode = node;
		node.focus();
		void ensureEngine();
		return () => {
			if (inputNode === node) inputNode = null;
		};
	};

	const attachList: Attachment<HTMLElement> = (node) => {
		listNode = node;
		return () => {
			if (listNode === node) listNode = null;
		};
	};

	function openPalette(initialQuery?: string) {
		if (typeof initialQuery === 'string') {
			query = initialQuery;
		}
		open = true;
	}

	function closePalette() {
		open = false;
	}

	onMount(() => {
		if (window.location.pathname !== '/') return;
		const initialQ = new URLSearchParams(window.location.search).get('q');
		if (initialQ) {
			openPalette(initialQ);
		}
	});

	function isTypingTarget(el: Element | null): boolean {
		if (!el) return false;
		const tag = el.tagName;
		return (
			tag === 'INPUT' ||
			tag === 'TEXTAREA' ||
			tag === 'SELECT' ||
			(el as HTMLElement).isContentEditable
		);
	}

	function handleWindowKeydown(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			if (open) closePalette();
			else openPalette();
		} else if (
			e.key === '/' &&
			!open &&
			!e.metaKey &&
			!e.ctrlKey &&
			!e.altKey &&
			!isTypingTarget(document.activeElement)
		) {
			e.preventDefault();
			openPalette();
		} else if (e.key === 'Escape' && open) {
			e.preventDefault();
			closePalette();
		}
	}

	const allMatchesForQuery = $derived.by(() => {
		if (!engine) return null;
		if (!query.trim()) return null;
		return runSearch(engine, query, 'all', engine.docs.length);
	});

	const results = $derived.by(() => {
		if (!engine)
			return {
				hits: [],
				suggestedTags: [],
				parsed: { tagFilters: [], text: '', trailingTagPrefix: null }
			};
		if (allMatchesForQuery) {
			const hits =
				scope === 'all'
					? allMatchesForQuery.hits.slice(0, 16)
					: allMatchesForQuery.hits.filter((h) => h.doc.drawer === scope).slice(0, 16);
			return {
				hits,
				suggestedTags: allMatchesForQuery.suggestedTags,
				parsed: allMatchesForQuery.parsed
			};
		}
		return runSearch(engine, query, scope, 16);
	});

	const scopeCounts = $derived.by(() => {
		if (!engine) return null;
		const counts: Record<Scope, number> = {
			all: 0,
			posts: 0,
			notes: 0,
			books: 0,
			recipes: 0,
			tools: 0
		};
		if (allMatchesForQuery) {
			counts.all = allMatchesForQuery.hits.length;
			for (const h of allMatchesForQuery.hits) counts[h.doc.drawer]++;
		} else {
			counts.all = engine.docs.length;
			for (const d of engine.docs) counts[d.drawer]++;
		}
		return counts;
	});

	const activeIdx = $derived(
		results.hits.length > 0 ? Math.min(selectedIdx, results.hits.length - 1) : 0
	);

	function scrollActiveIntoView(idx: number) {
		const item = listNode?.querySelector<HTMLElement>(`[data-search-idx="${idx}"]`);
		item?.scrollIntoView({ block: 'nearest' });
	}

	function handleInputKeydown(e: KeyboardEvent) {
		const count = results.hits.length;
		if (e.key === 'ArrowDown' && count > 0) {
			e.preventDefault();
			const next = (activeIdx + 1) % count;
			selectedIdx = next;
			scrollActiveIntoView(next);
		} else if (e.key === 'ArrowUp' && count > 0) {
			e.preventDefault();
			const next = (activeIdx - 1 + count) % count;
			selectedIdx = next;
			scrollActiveIntoView(next);
		} else if (e.key === 'Enter' && count > 0) {
			e.preventDefault();
			const target = results.hits[activeIdx]?.doc.url;
			if (target) {
				closePalette();
				void goto(target);
			}
		}
	}

	function applyTag(tag: string) {
		query = toggleTagInQuery(query, tag);
		selectedIdx = 0;
		inputNode?.focus();
	}

	function selectScope(next: Scope) {
		scopeOverride = next;
		selectedIdx = 0;
		inputNode?.focus();
	}
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/35 px-3 pt-3 backdrop-blur-[1px] sm:px-4 sm:pt-[10vh]"
		onclick={(e) => {
			if (e.target === e.currentTarget) closePalette();
		}}
	>
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Search khalido.org"
			class="w-full max-w-xl overflow-hidden rounded-lg border border-stone-300 bg-white shadow-xl"
		>
			<!-- Warm header strip echoing khalido.org's yellow top bar -->
			<div class="flex items-center gap-2.5 border-b border-yellow-200/90 bg-yellow-100/80 px-3.5 py-2.5">
				<span class="shrink-0 font-mono text-xs font-bold text-stone-500" aria-hidden="true">/</span>
				<input
					{@attach attachInput}
					bind:value={query}
					oninput={() => (selectedIdx = 0)}
					onkeydown={handleInputKeydown}
					type="search"
					placeholder={scope === 'all'
						? 'Search all posts, notes, books, tools, or #tag…'
						: `Search all ${scope} (or switch to All)…`}
					class="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none"
				/>
				<button
					type="button"
					onclick={closePalette}
					class="shrink-0 rounded border border-yellow-300 bg-yellow-50/80 px-1.5 py-0.5 font-mono text-[10px] text-stone-500 hover:border-stone-400 hover:bg-white hover:text-stone-800"
				>
					esc
				</button>
			</div>

			<!-- Full-corpus scope switcher (auto-selects current drawer, searches every page) -->
			<div class="flex flex-wrap items-center gap-1 border-b border-stone-100 bg-stone-50/80 px-3.5 py-1.5 text-[11px]">
				{#each SCOPES as s (s.id)}
					{const count = $derived(scopeCounts ? scopeCounts[s.id] : null)}
					<button
						type="button"
						onclick={() => selectScope(s.id)}
						class="rounded px-2 py-0.5 font-medium transition-colors {scope === s.id
							? 'bg-stone-900 text-white'
							: count === 0
								? 'text-stone-300 hover:bg-stone-100 hover:text-stone-600'
								: 'text-stone-500 hover:bg-stone-200/70 hover:text-stone-900'}"
					>
						{s.label}{#if count !== null}
							<span class="ml-1 font-mono text-[10px] opacity-70">{count}</span>
						{/if}
					</button>
				{/each}
			</div>

			<!-- Active #tags + suggested #tags -->
			{#if results.parsed.tagFilters.length > 0 || results.suggestedTags.length > 0}
				<div class="flex flex-wrap items-center gap-1.5 border-b border-stone-100 bg-stone-50/40 px-3.5 py-1.5 text-xs">
					{#each results.parsed.tagFilters as tag (tag)}
						<button
							type="button"
							onclick={() => applyTag(tag)}
							class="rounded-full bg-stone-900 px-2.5 py-0.5 font-mono text-[11px] font-medium text-white hover:bg-stone-700"
						>
							#{tag} ×
						</button>
					{/each}
					{#each results.suggestedTags as t (t.tag)}
						<button
							type="button"
							onclick={() => applyTag(t.tag)}
							class="rounded-full border border-stone-200 bg-white px-2.5 py-0.5 font-mono text-[11px] text-stone-700 hover:border-blue-400 hover:text-blue-700"
						>
							#{t.tag}
						</button>
					{/each}
				</div>
			{/if}

			<div {@attach attachList} class="max-h-[65vh] divide-y divide-stone-100 overflow-y-auto sm:max-h-[55vh]">
				{#if loading}
					<div class="px-4 py-8 text-center font-mono text-xs text-stone-400">
						Loading search index…
					</div>
				{:else if loadError}
					<div class="px-4 py-8 text-center text-sm text-stone-600">
						Search index failed to load.
						<button
							type="button"
							onclick={() => ensureEngine(true)}
							class="ml-1.5 font-medium text-blue-700 hover:underline"
						>
							Retry
						</button>
					</div>
				{:else if results.hits.length === 0}
					<div class="px-4 py-8 text-center text-sm text-stone-500">
						No matches in {scope === 'all' ? 'the archive' : scope} for “{query}”.
						{#if scope !== 'all'}
							<button
								type="button"
								onclick={() => selectScope('all')}
								class="ml-1 font-medium text-blue-700 hover:underline"
							>
								Search all →
							</button>
						{:else}
							Try a shorter word or <span class="font-mono text-stone-700">#tag</span>.
						{/if}
					</div>
				{:else}
					{#each results.hits as hit, i (hit.doc.id)}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={hit.doc.url}
							data-search-idx={i}
							onclick={closePalette}
							onmouseenter={() => (selectedIdx = i)}
							class="block border-l-2 px-3.5 py-2.5 transition-colors {i === activeIdx
								? 'border-blue-700 bg-yellow-50/90'
								: 'border-transparent hover:bg-stone-50'}"
						>
							<div class="flex items-baseline gap-2">
								<span class="truncate text-sm font-semibold text-stone-900">
									{hit.doc.title}
								</span>
								{#if hit.doc.drawer === 'tools'}
									<span class="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-600">
										tool
									</span>
								{:else if hit.doc.drawer === 'notes'}
									<span class="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] text-amber-700">
										{hit.doc.kind}
									</span>
								{:else if hit.doc.drawer !== 'posts'}
									<span class="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-500">
										{hit.doc.drawer.slice(0, -1)}
									</span>
								{/if}
								{#if hit.doc.date}
									<span class="ml-auto shrink-0 font-mono text-[11px] text-stone-400">
										{hit.doc.date.slice(0, 7)}
									</span>
								{/if}
							</div>
							{#if hit.snippet && hit.snippet.length > 0}
								<p class="mt-0.5 line-clamp-2 text-xs leading-snug text-stone-600">
									{#each hit.snippet as part, idx (idx)}
										{#if part.mark}
											<mark class="rounded-xs bg-yellow-200/90 px-0.5 text-stone-950">{part.text}</mark>
										{:else}
											{part.text}
										{/if}
									{/each}
								</p>
							{:else if hit.doc.excerpt}
								<p class="mt-0.5 line-clamp-1 text-xs text-stone-500">{hit.doc.excerpt}</p>
							{/if}
						</a>
						<!-- eslint-enable -->
					{/each}
				{/if}
			</div>

			<div class="flex items-center justify-between border-t border-stone-200/80 bg-stone-50/80 px-3.5 py-1.5 font-mono text-[11px] text-stone-500">
				<span class="hidden sm:inline">↑↓ select · ↵ open · #tag filter</span>
				<span class="sm:hidden">#tag to filter</span>
				<a href={resolve('/tags')} onclick={closePalette} class="text-stone-600 hover:text-blue-700 hover:underline">all tags →</a>
			</div>
		</div>
	</div>
{/if}
