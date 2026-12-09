<script lang="ts">
	import type { AnySvelteComponent, EmbedLoader, MarkdownSegment } from './types.ts';

	let {
		segments = [],
		html = '',
		embeds = {},
		resolveEmbed,
		sourcePath = ''
	}: {
		segments?: MarkdownSegment[];
		html?: string;
		embeds?: Record<string, EmbedLoader>;
		resolveEmbed?: (name: string, sourcePath?: string) => EmbedLoader | undefined;
		sourcePath?: string;
	} = $props();

	let loaded = $state<Record<string, AnySvelteComponent>>({});

	function getLoader(name: string): EmbedLoader | undefined {
		return resolveEmbed ? resolveEmbed(name, sourcePath) : embeds[name];
	}

	function cacheKey(name: string): string {
		return sourcePath ? `${sourcePath}::${name}` : name;
	}

	$effect(() => {
		const needed: Array<{ key: string; loader: EmbedLoader }> = [];
		for (const seg of segments) {
			if (seg.type !== 'embed') continue;
			const loader = getLoader(seg.name);
			const key = cacheKey(seg.name);
			if (loader && !loaded[key] && !needed.some((n) => n.key === key)) {
				needed.push({ key, loader });
			}
		}
		for (const { key, loader } of needed) {
			void loader().then((mod) => {
				loaded = { ...loaded, [key]: mod.default };
			});
		}
	});
</script>

{#if segments.length > 0}
	{#each segments as seg, i (i)}
		{#if seg.type === 'html'}
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html seg.html}
		{:else}
			{@const loader = getLoader(seg.name)}
			{@const key = cacheKey(seg.name)}
			{#if !loader}
				<div class="not-prose my-4 rounded border border-amber-200 bg-amber-50 px-3 py-2 font-mono text-xs text-amber-800">
					Unknown component: <strong>&lt;{seg.name} /&gt;</strong>
				</div>
			{:else if loaded[key]}
				{@const EmbedComponent = loaded[key]}
				<div class="not-prose my-5">
					<EmbedComponent {...seg.props} />
				</div>
			{:else}
				<div class="not-prose my-5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-4 text-xs text-stone-400">
					Loading {seg.name}…
				</div>
			{/if}
		{/if}
	{/each}
{:else if html}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html html}
{/if}
