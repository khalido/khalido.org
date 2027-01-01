<script lang="ts">
	import { resolve } from '$app/paths';
	import HomeFeed from '#lib/components/HomeFeed.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>khalido.org</title>
	<meta
		name="description"
		content="Khalid Omar's personal blog — posts, notes, books, recipes, and interactive browser tools."
	/>
	{#if data.pagination.totalPages > 1}
		<link rel="next" href={resolve('/page/[page]', { page: '2' })} />
	{/if}
</svelte:head>

<HomeFeed
	items={data.items}
	pagination={data.pagination}
	topTags={data.topTags}
	totalTagCount={data.totalTagCount}
/>
