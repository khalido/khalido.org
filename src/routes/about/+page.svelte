<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>About — khalido.org</title>
</svelte:head>

<article class="prose max-w-3xl">
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html data.html}
</article>
