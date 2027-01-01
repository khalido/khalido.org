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

<div class="max-w-2xl space-y-5">
	<div class="flex flex-wrap items-baseline justify-between gap-3">
		<StreamFilter active="books" />
		<div class="flex items-center gap-2 font-mono text-xs text-stone-400">
			<span>{data.books.length} books</span>
			<span class="text-stone-300">·</span>
			<span>sort:</span>
			{#each ['date', 'rating', 'title'] as mode (mode)}
				<button
					type="button"
					onclick={() => (sortBy = mode as 'date' | 'title' | 'rating')}
					class={sortBy === mode
						? 'font-semibold text-stone-900 underline decoration-stone-400 underline-offset-4'
						: 'text-stone-500 transition-colors hover:text-stone-900'}
				>
					{mode}
				</button>
			{/each}
		</div>
	</div>

	<div class="divide-y divide-stone-100 border-t border-stone-200">
		{#each sorted as book (book.slug)}
			<article class="py-4">
				<div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
					<a
						href={resolve('/books/[slug]', { slug: book.slug })}
						class="text-[16.5px] font-semibold leading-snug text-stone-950 hover:text-blue-700 hover:underline"
					>
						{book.title}
					</a>
					{#if book.bookAuthor}
						<span class="text-xs text-stone-600">by {book.bookAuthor}</span>
					{/if}
					{#if typeof book.rating === 'number'}
						<span class="font-mono text-xs text-amber-600">★{book.rating}/5</span>
					{/if}
				</div>
				{#if book.excerpt}
					<p class="mt-1.5 text-[15px] leading-[1.6] text-stone-700">{book.excerpt}</p>
				{/if}
				<p class="mt-2 font-mono text-[12px] leading-snug text-stone-500">
					{#if book.date}
						<time datetime={book.date}>{book.date}</time>
					{/if}
					{#if book.tags.length}
						<span class="mx-1.5 text-stone-300">/</span>
						{#each book.tags as tag, ti (tag)}
							{#if ti > 0}<span class="text-stone-300">, </span>{/if}<a
								href={resolve('/tags/[tag]', { tag })}
								class="hover:text-blue-700 hover:underline"
							>{tag}</a>
						{/each}
					{/if}
				</p>
			</article>
		{/each}
	</div>
</div>
