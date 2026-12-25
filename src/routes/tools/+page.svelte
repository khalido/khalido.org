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

<div class="lg:grid lg:grid-cols-[minmax(0,42rem)_15.5rem] lg:items-start lg:justify-between lg:gap-10">
	<div class="min-w-0">
		<header class="mb-7">
			<h1 class="text-2xl font-bold tracking-tight text-stone-900">Tools</h1>
			<p class="mt-1 text-sm text-stone-500">
				Small interactive tools built for my own use — mostly running locally in your browser.
			</p>
		</header>

		{#each sections as section (section.name)}
			<section class="mb-8" id="section-{section.name.toLowerCase()}">
				<h2 class="mb-3 border-b border-stone-200 pb-1 font-mono text-xs font-semibold uppercase tracking-wider text-stone-400">
					{section.name}
				</h2>
				<div class="divide-y divide-stone-100">
					{#each section.tools as tool (tool.slug)}
						<div class="py-3 first:pt-1">
							<div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
								<!-- eslint-disable svelte/no-navigation-without-resolve -->
								<a href="/tools/{tool.slug}" class="text-[15.5px] font-semibold text-stone-950 hover:underline">
									{tool.name}
								</a>
								<!-- eslint-enable -->
								<span
									class="rounded px-1.5 py-0.5 font-mono text-[10px] {tool.runtime === 'local'
										? 'bg-emerald-50 text-emerald-700'
										: 'bg-amber-50 text-amber-700'}"
								>
									{tool.runtime === 'local' ? 'in-browser' : 'BYOK'}
								</span>
								{#if tool.test}
									<span class="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] text-stone-500">
										experiment
									</span>
								{/if}
								{#if tool.updated}
									<span class="ml-auto font-mono text-[11px] text-stone-400">
										updated {formatMonth(tool.updated)}
									</span>
								{/if}
							</div>
							<p class="mt-0.5 text-sm leading-relaxed text-stone-600">{tool.desc}</p>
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

			<div class="space-y-2 border-t border-stone-100 pt-4">
				<div class="text-xs font-semibold uppercase tracking-wider text-stone-400">Experiments</div>
				<button
					type="button"
					onclick={() => (showTests = !showTests)}
					class="rounded border px-2 py-0.5 text-xs transition-colors {showTests
						? 'border-stone-900 bg-stone-900 text-white'
						: 'border-stone-200 text-stone-500 hover:border-stone-400 hover:text-stone-800'}"
				>
					{showTests ? 'Hide experimental tools' : 'Show experimental tools'}
				</button>
			</div>

			<div class="border-t border-stone-100 pt-4">
				<a
					href={resolve('/tools/settings')}
					class="text-sm font-medium text-stone-700 transition-colors hover:text-stone-950 hover:underline"
				>
					API Key Settings →
				</a>
				<p class="mt-1 text-xs leading-snug text-stone-400">
					Optional keys for BYOK tools, stored only in your browser's localStorage.
				</p>
			</div>
		</div>
	</aside>
</div>
