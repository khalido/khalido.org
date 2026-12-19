<script lang="ts">
	import { resolve } from '$app/paths';
	import { TOOLS, type ToolManifestEntry } from '#lib/tools.ts';

	let showTests = $state(false);

	const categories: ToolManifestEntry['category'][] = ['AI', 'Reading', 'Utilities'];

	const sections = $derived(
		categories
			.map((name) => ({
				name,
				tools: TOOLS.filter((t) => t.category === name && (showTests || !t.test))
			}))
			.filter((s) => s.tools.length > 0)
	);

	function formatMonth(iso: string): string {
		const d = new Date(iso + 'T00:00:00Z');
		if (Number.isNaN(d.getTime())) return iso;
		return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', timeZone: 'UTC' });
	}
</script>

<svelte:head>
	<title>Tools — khalido.org</title>
</svelte:head>

<div class="lg:grid lg:grid-cols-[minmax(0,1fr)_12rem] lg:items-start lg:gap-10">
	<div class="min-w-0 max-w-2xl">
		<header class="mb-7">
			<h1 class="text-2xl font-bold tracking-tight text-stone-900">Tools</h1>
			<p class="mt-1 text-sm text-stone-500">
				Small interactive tools built for my own use — mostly running locally in your browser.
			</p>
		</header>

		{#each sections as section (section.name)}
			<section class="mb-8" id="section-{section.name.toLowerCase()}">
				<h2 class="mb-3 text-xs font-semibold uppercase tracking-wider text-stone-400">
					{section.name}
				</h2>
				<div class="space-y-2.5">
					{#each section.tools as tool (tool.slug)}
						<div class="flex flex-wrap items-baseline gap-x-2">
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							<a href="/tools/{tool.slug}" class="shrink-0 font-semibold text-stone-900 hover:underline">
								{tool.name}
							</a>
							<!-- eslint-enable -->
							<span class="text-sm text-stone-500">— {tool.desc}</span>
							{#if tool.updated}
								<span class="font-mono text-[11px] text-stone-400">
									updated {formatMonth(tool.updated)}
								</span>
							{/if}
							{#if tool.test}
								<span class="rounded bg-stone-100 px-1 py-0.5 font-mono text-[10px] text-stone-400">
									test
								</span>
							{/if}
						</div>
					{/each}
				</div>
			</section>
		{/each}
	</div>

	<aside class="mt-8 border-t border-stone-200 pt-5 lg:mt-0 lg:border-t-0 lg:pt-0">
		<div class="sticky top-8 space-y-5">
			<nav class="space-y-1.5 text-sm">
				{#each sections as section (section.name)}
					<a
						href="#section-{section.name.toLowerCase()}"
						class="block text-stone-500 transition-colors hover:text-stone-900"
					>
						{section.name}
					</a>
				{/each}
			</nav>

			<div class="space-y-2">
				<div class="border-b border-stone-200 pb-1 text-xs font-medium text-stone-500">Filter</div>
				<button
					type="button"
					onclick={() => (showTests = !showTests)}
					class="rounded border px-2 py-0.5 text-xs transition-colors {showTests
						? 'border-stone-900 bg-stone-900 text-white'
						: 'border-stone-200 text-stone-400 hover:border-stone-300'}"
				>
					tests
				</button>
			</div>

			<div class="border-t border-stone-200 pt-3">
				<a
					href={resolve('/tools/settings')}
					class="text-sm text-stone-500 transition-colors hover:text-stone-900"
				>
					Settings (API keys)
				</a>
			</div>
		</div>
	</aside>
</div>
