<script lang="ts">
	import ArticleLayout from '#lib/components/ArticleLayout.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.post.title} — khalido.org</title>
</svelte:head>

<ArticleLayout
	meta={data.post}
	headings={data.post.headings}
	html={data.post.html}
	segments={data.post.segments}
/>
