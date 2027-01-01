<script lang="ts">
	import { resolve } from '$app/paths';
	import HomeFeed from '#lib/components/HomeFeed.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Page {data.pagination.page} — khalido.org</title>
	<meta
		name="description"
		content="Khalid Omar's personal blog — archive page {data.pagination.page} of {data.pagination.totalPages}."
	/>
	<link
		rel="prev"
		href={data.pagination.page === 2
			? resolve('/')
			: resolve('/page/[page]', { page: String(data.pagination.page - 1) })}
	/>
	{#if data.pagination.page < data.pagination.totalPages}
		<link rel="next" href={resolve('/page/[page]', { page: String(data.pagination.page + 1) })} />
	{/if}
</svelte:head>

<HomeFeed
	items={data.items}
	pagination={data.pagination}
	topTags={data.topTags}
	totalTagCount={data.totalTagCount}
/>
