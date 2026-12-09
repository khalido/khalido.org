<script lang="ts">
	import ArticleLayout from '#lib/components/ArticleLayout.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{data.recipe.title} — Recipes — khalido.org</title>
</svelte:head>

<ArticleLayout
	meta={data.recipe}
	headings={data.recipe.headings}
	html={data.recipe.html}
	segments={data.recipe.segments}
/>
