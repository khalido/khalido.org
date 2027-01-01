<script lang="ts">
	import ArticleLayout from '#lib/components/ArticleLayout.svelte';
	import RecipeView from '#lib/components/RecipeView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const hasFootnotes = $derived(Boolean(data.parsed.footnotesHtml));
	const ldJsonScript = $derived(
		data.parsed.jsonLd
			? `<script type="application/ld+json">${data.parsed.jsonLd}</` + 'script>'
			: ''
	);
</script>

<svelte:head>
	<title>{data.recipe.title} — Recipes — khalido.org</title>
	{#if ldJsonScript}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html ldJsonScript}
	{/if}
</svelte:head>

{#if data.parsed.canUseCookMode}
	<ArticleLayout
		meta={data.recipe}
		headings={data.recipe.headings}
		sidenotes={hasFootnotes}
		hideMobileToc={true}
	>
		<RecipeView
			slug={data.recipe.slug}
			title={data.recipe.title}
			servings={data.recipe.servings}
			parsed={data.parsed}
		/>
	</ArticleLayout>
{:else}
	<ArticleLayout
		meta={data.recipe}
		headings={data.recipe.headings}
		html={data.recipe.html}
		segments={data.recipe.segments}
		hideMobileToc={true}
	/>
{/if}
