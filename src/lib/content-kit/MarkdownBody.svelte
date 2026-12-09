<script lang="ts">
	import type { AnySvelteComponent, EmbedLoader, MarkdownSegment } from './types.ts';

	let {
		segments = [],
		html = '',
		embeds = {}
	}: {
		segments?: MarkdownSegment[];
		html?: string;
		embeds?: Record<string, EmbedLoader>;
	} = $props();

	let loaded = $state<Record<string, AnySvelteComponent>>({});

	$effect(() => {
		const needed: string[] = [];
		for (const seg of segments) {
			if (
				seg.type === 'embed' &&
				embeds[seg.name] &&
				!loaded[seg.name] &&
				!needed.includes(seg.name)
			) {
				needed.push(seg.name);
			}
		}
		for (const name of needed) {
			void embeds[name]().then((mod) => {
				loaded = { ...loaded, [name]: mod.default };
			});
		}
	});
</script>

{#if segments.length > 0}
	{#each segments as seg, i (i)}
		{#if seg.type === 'html'}
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html seg.html}
		{:else if !embeds[seg.name]}
			<div class="not-prose my-4 rounded border border-amber-200 bg-amber-50 px-3 py-2 font-mono text-xs text-amber-800">
				Unknown embed component: <strong>{seg.name}</strong>
			</div>
		{:else if loaded[seg.name]}
			{@const EmbedComponent = loaded[seg.name]}
			<div class="not-prose my-5">
				<EmbedComponent {...seg.props} />
			</div>
		{:else}
			<div class="not-prose my-5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-4 text-xs text-stone-400">
				Loading {seg.name}…
			</div>
		{/if}
	{/each}
{:else if html}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html html}
{/if}
