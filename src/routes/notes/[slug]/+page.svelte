<script lang="ts">
	import ArticleLayout from '#lib/components/ArticleLayout.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.note.title} — khalido.org</title>
</svelte:head>

<ArticleLayout
	meta={data.note}
	headings={data.note.headings}
	html={data.note.html}
	segments={data.note.segments}
/>
