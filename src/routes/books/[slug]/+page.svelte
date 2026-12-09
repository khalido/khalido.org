<script lang="ts">
	import ArticleLayout from '#lib/components/ArticleLayout.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.book.title} — Books — khalido.org</title>
</svelte:head>

<ArticleLayout
	meta={data.book}
	headings={data.book.headings}
	html={data.book.html}
	segments={data.book.segments}
/>
