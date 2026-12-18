<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		loadSearchEngine,
		runSearch,
		toggleTagInQuery,
		type SearchDrawer
	} from '#lib/search.ts';

	let {
		open = $bindable(false)
	}: {
		open?: boolean;
	} = $props();

	let query = $state('');
	let drawerFilter = $state<'all' | SearchDrawer>('all');
	let selectedIdx = $state(0);
	let inputEl = $state<HTMLInputElement | null>(null);
	let engine = $state.raw<Awaited<ReturnType<typeof loadSearchEngine>> | null>(null);
	let loading = $state(false);

	async function ensureEngine() {
		if (engine || loading) return;
		loading = true;
		try {
			engine = await loadSearchEngine();
		} catch (err) {
			console.error('Search index load failed:', err);
		} finally {
			loading = false;
		}
	}

	async function focusPalette() {
		await tick();
		inputEl?.focus();
		void ensureEngine();
	}

	function openPalette() {
		open = true;
		selectedIdx = 0;
		void focusPalette();
	}

	function closePalette() {
		open = false;
		query = '';
		drawerFilter = 'all';
		selectedIdx = 0;
	}

	function handleWindowKeydown(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			if (open) closePalette();
			else openPalette();
		} else if (e.key === 'Escape' && open) {
			e.preventDefault();
			closePalette();
		}
	}

	$effect(() => {
		if (open) {
			void focusPalette();
		}
	});

	const results = $derived.by(() => {
		if (!engine) return { hits: [], suggestedTags: [], parsed: { tagFilters: [], text: '', trailingTagPrefix: null } };
		return runSearch(engine, query, drawerFilter, 12);
	});

	const activeIdx = $derived(
		results.hits.length > 0 ? Math.min(selectedIdx, results.hits.length - 1) : 0
	);

	function handleInputKeydown(e: KeyboardEvent) {
		const count = results.hits.length;
		if (e.key === 'ArrowDown' && count > 0) {
			e.preventDefault();
			selectedIdx = (activeIdx + 1) % count;
		} else if (e.key === 'ArrowUp' && count > 0) {
			e.preventDefault();
			selectedIdx = (activeIdx - 1 + count) % count;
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
		inputEl?.focus();
	}

	const drawerOptions: ('all' | SearchDrawer)[] = ['all', 'posts', 'notes', 'books', 'recipes', 'tools'];
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-50 flex items-start justify-center bg-stone-900/40 px-4 pt-[10vh] backdrop-blur-[1px]"
		onclick={(e) => {
			if (e.target === e.currentTarget) closePalette();
		}}
	>
		<div
			role="dialog"
			aria-modal="true"
			aria-label="Search khalido.org"
			class="w-full max-w-xl overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl"
		>
			<div class="flex items-center gap-2 border-b border-stone-200 px-3.5 py-2.5">
				<input
					bind:this={inputEl}
					bind:value={query}
					oninput={() => (selectedIdx = 0)}
					onkeydown={handleInputKeydown}
					type="search"
					placeholder="Search posts, body text, recipes, tools, or #tag…"
					class="w-full bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
				/>
				<button
					type="button"
					onclick={closePalette}
					class="shrink-0 rounded border border-stone-200 px-1.5 py-0.5 font-mono text-[10px] text-stone-400 hover:text-stone-700"
				>
					esc
				</button>
			</div>

			<!-- Compact drawer filter bar -->
			<div class="flex flex-wrap items-center gap-1 border-b border-stone-100 bg-stone-50/70 px-3.5 py-1.5">
				{#each drawerOptions as d (d)}
					<button
						type="button"
						onclick={() => {
							drawerFilter = d;
							selectedIdx = 0;
						}}
						class="rounded px-2 py-0.5 text-[11px] transition-colors {drawerFilter === d
							? 'bg-stone-800 font-medium text-white'
							: 'text-stone-600 hover:bg-stone-200/70 hover:text-stone-900'}"
					>
						{d}
					</button>
				{/each}
			</div>

			<!-- Active #tags + suggested #tags -->
			{#if results.parsed.tagFilters.length > 0 || results.suggestedTags.length > 0}
				<div class="flex flex-wrap items-center gap-1.5 border-b border-stone-100 px-3.5 py-1.5 text-[11px]">
					{#each results.parsed.tagFilters as tag (tag)}
						<button
							type="button"
							onclick={() => applyTag(tag)}
							class="rounded-full bg-pink-600 px-2 py-0.5 font-mono text-[10px] font-medium text-white hover:bg-pink-700"
						>
							#{tag} ×
						</button>
					{/each}
					{#each results.suggestedTags as t (t.tag)}
						<button
							type="button"
							onclick={() => applyTag(t.tag)}
							class="rounded-full border border-stone-200 bg-white px-2 py-0.5 font-mono text-[10px] text-stone-600 hover:border-pink-300 hover:bg-pink-50 hover:text-pink-700"
						>
							#{t.tag} <span class="text-stone-400">{t.count}</span>
						</button>
					{/each}
				</div>
			{/if}

			<div class="max-h-[55vh] overflow-y-auto divide-y divide-stone-100">
				{#if loading}
					<div class="px-4 py-8 text-center font-mono text-xs text-stone-400">
						Loading search index…
					</div>
				{:else if results.hits.length === 0}
					<div class="px-4 py-8 text-center text-xs text-stone-500">
						No matches for “{query}”. Try a shorter word or <span class="font-mono">#tag</span>.
					</div>
				{:else}
					{#each results.hits as hit, i (hit.doc.id)}
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							href={hit.doc.url}
							onclick={closePalette}
							onmouseenter={() => (selectedIdx = i)}
							class="block px-3.5 py-2.5 transition-colors {i === activeIdx ? 'bg-stone-100/90' : 'hover:bg-stone-50'}"
						>
							<div class="flex items-baseline gap-2">
								<span class="rounded bg-stone-200/70 px-1.5 py-0.5 font-mono text-[10px] text-stone-600">
									{hit.doc.drawer}
								</span>
								<span class="truncate text-sm font-semibold text-stone-900">
									{hit.doc.title}
								</span>
								{#if hit.doc.date}
									<span class="ml-auto shrink-0 font-mono text-[10px] text-stone-400">
										{hit.doc.date.slice(0, 7)}
									</span>
								{/if}
							</div>
							{#if hit.snippet && hit.snippet.length > 0}
								<p class="mt-0.5 line-clamp-2 text-xs leading-snug text-stone-600">
									{#each hit.snippet as part, idx (idx)}
										{#if part.mark}
											<mark class="rounded-xs bg-yellow-200/85 px-0.5 text-stone-950">{part.text}</mark>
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

			<div class="flex items-center justify-between border-t border-stone-100 bg-stone-50/70 px-3.5 py-1.5 font-mono text-[10px] text-stone-400">
				<span>↑↓ navigate · ↵ open · #tag to filter</span>
				<a href={resolve('/tags')} onclick={closePalette} class="hover:text-stone-700">all tags →</a>
			</div>
		</div>
	</div>
{/if}
