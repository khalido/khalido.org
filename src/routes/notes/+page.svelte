<script lang="ts">
	import ContentStream from '#lib/components/ContentStream.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Notes & Links — khalido.org</title>
</svelte:head>

<div class="max-w-2xl">
	<ContentStream items={data.items} showFilter={true} activeFilter="notes" />
</div>
