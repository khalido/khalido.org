<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { getToolBySlug } from '#lib/tools.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const tool = $derived.by(() => {
		const p = page.url.pathname;
		if (!p.startsWith('/tools/')) return undefined;
		const slug = p.slice('/tools/'.length).replace(/\/.*$/, '');
		return slug ? getToolBySlug(slug) : undefined;
	});
</script>

{@render children()}

{#if tool?.references?.length}
	<aside
		aria-label="References and inspiration"
		class={tool.fullWidth
			? 'mx-auto mt-10 max-w-5xl border-t border-stone-200 px-4 pt-5 pb-8 sm:px-6'
			: 'mt-12 border-t border-stone-200 pt-5'}
	>
		<div class="flex flex-wrap items-baseline justify-between gap-2">
			<h2 class="text-xs font-semibold uppercase tracking-wider text-stone-400">
				References &amp; inspiration
			</h2>
			<a href={resolve('/tools')} class="text-xs text-stone-400 hover:text-stone-700 hover:underline">
				← all tools
			</a>
		</div>
		<ul class="mt-2.5 space-y-1 text-xs text-stone-600">
			{#each tool.references as ref (ref.url)}
				<li>
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<a
						href={ref.url}
						target="_blank"
						rel="noopener noreferrer"
						class="font-medium text-stone-700 underline decoration-stone-300 underline-offset-2 hover:text-stone-900"
					>
						{ref.title} ↗
					</a>
					<!-- eslint-enable -->
					{#if ref.note}
						<span class="text-stone-400"> — {ref.note}</span>
					{/if}
				</li>
			{/each}
		</ul>
	</aside>
{/if}
