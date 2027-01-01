<script lang="ts">
	import { resolve } from '$app/paths';
	import StreamFilter from '#lib/components/StreamFilter.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let sortBy = $state<'date' | 'title' | 'rating'>('date');

	const sorted = $derived.by(() => {
		const copy = [...data.books];
		if (sortBy === 'title') return copy.sort((a, b) => a.title.localeCompare(b.title));
		if (sortBy === 'rating') {
			return copy.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.date.localeCompare(a.date));
		}
		return copy.sort((a, b) => b.date.localeCompare(a.date));
	});
</script>

<svelte:head>
	<title>Books — khalido.org</title>
</svelte:head>

<div class="max-w-2xl space-y-6">
	<StreamFilter active="books" />

	<header class="flex flex-wrap items-baseline justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold tracking-tight text-stone-900">Books</h1>
			<p class="mt-1 text-sm text-stone-500">{data.books.length} book notes &amp; reviews.</p>
		</div>
		<div class="flex items-center gap-1.5 text-xs">
			<span class="text-stone-400">Sort:</span>
			{#each ['date', 'rating', 'title'] as mode (mode)}
				<button
					type="button"
					onclick={() => (sortBy = mode as 'date' | 'title' | 'rating')}
					class="rounded px-2 py-1 transition-colors {sortBy === mode
						? 'bg-stone-900 font-medium text-white'
						: 'bg-stone-100 text-stone-600 hover:bg-stone-200'}"
				>
					{mode}
				</button>
			{/each}
		</div>
	</header>

	<div class="divide-y divide-stone-100">
		{#each sorted as book (book.slug)}
			<article class="py-3.5 first:pt-1">
				<div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
					<a href={resolve('/books/[slug]', { slug: book.slug })} class="font-semibold text-stone-900 hover:underline">
						{book.title}
					</a>
					{#if book.bookAuthor}
						<span class="text-xs text-stone-500">by {book.bookAuthor}</span>
					{/if}
					{#if typeof book.rating === 'number'}
						<span class="font-mono text-xs text-amber-600">★ {book.rating}/5</span>
					{/if}
					<time datetime={book.date} class="ml-auto font-mono text-xs text-stone-400">
						{book.date || '—'}
					</time>
				</div>
				{#if book.excerpt}
					<p class="mt-1 text-sm text-stone-600">{book.excerpt}</p>
				{/if}
				{#if book.tags.length}
					<div class="mt-1.5 flex flex-wrap gap-1.5">
						{#each book.tags as tag (tag)}
							<a href={resolve('/tags/[tag]', { tag })} class="text-xs text-pink-600/80 hover:underline">
								{tag}
							</a>
						{/each}
					</div>
				{/if}
			</article>
		{/each}
	</div>
</div>
