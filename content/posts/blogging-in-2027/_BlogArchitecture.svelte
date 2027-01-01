<script lang="ts">
	import { resolve } from '$app/paths';

	type Era = 'now' | 'before';

	interface Stage {
		id: string;
		label: string;
		sub: string;
		summary: string;
		details: string[];
		linkHref?: string;
		linkLabel?: string;
	}

	// Each era shares the same interactive node-inspector layout so flipping the toggle
	// makes the architectural contrast immediate without walls of prose.
	const STAGES: Record<Era, Stage[]> = {
		now: [
			{
				id: 'write',
				label: '1. Markdown',
				sub: 'content/',
				summary: 'Plain markdown files edited in Obsidian or an editor across four folders.',
				details: [
					'posts/, notes/, books/, recipes/ — folders control layout, tags handle topics',
					'Flat YYYY-MM-DD-slug.md files for quick asides; folder/index.md when a post has bespoke Svelte charts',
					'draft: true entries stay visible in dev and are stripped from every production bundle & feed'
				]
			},
			{
				id: 'validate',
				label: '2. content-kit',
				sub: 'Vite + Zod v4',
				summary: 'A ~150-line internal library loads every markdown file at build time with zero node:fs.',
				details: [
					'import.meta.glob(..., { query: "?raw", eager: true }) gives instant Vite HMR on edits',
					'Zod v4 strict schemas fail the build immediately on bad dates, typos, or mismatched note filenames',
					'Tags normalize once to lowercase kebab-case for search, RSS, and /feed.json'
				]
			},
			{
				id: 'render',
				label: '3. Render & Embeds',
				sub: 'Sätteri + Svelte 5',
				summary: 'Static markdown compiles to HTML; interactive Svelte widgets lazy-load only on posts that use them.',
				details: [
					'Sätteri + fine-grained Shiki highlight code blocks at build time (zero client highlighter JS)',
					'GFM footnotes auto-promote into Paper Mono margin sidenotes on desktop and inline taps on mobile',
					'Colocated _Chart.svelte widgets, <CodeRunner />, <YouTube />, and <Tweet /> load lazily per post'
				],
				linkHref: '/posts/flood-fill',
				linkLabel: 'See an interactive post →'
			},
			{
				id: 'ship',
				label: '4. Ship',
				sub: 'GitHub → Workers',
				summary: 'Pushing to main builds static HTML + edge routes and deploys straight to Cloudflare Workers.',
				details: [
					'SvelteKit 3 + @sveltejs/adapter-cloudflare prerenders all reading pages (~835 static assets)',
					'Edge Worker handles dynamic routes with ~20ms cold start; browser tools run WASM/WebGPU client-side',
					'Zero backend database to patch or babysit'
				],
				linkHref: '/data/oil',
				linkLabel: 'See live browser EIA chart →'
			},
			{
				id: 'consume',
				label: '5. Read & Query',
				sub: 'Humans + Agents',
				summary: 'Every post ships as clean HTML, a raw .md twin, RSS, /llms.txt, and /feed.json.',
				details: [
					'⌘K / / lazy-loads Fuse 7.6 + a static search index with #tag filtering on first open',
					'Every entry exposes a <url>.md twin alongside /llms.txt for agents',
					'/feed.json feeds work-tagged links straight into khalido.dev'
				],
				linkHref: '/posts/coderunner',
				linkLabel: 'See CodeRunner live cells →'
			}
		],
		before: [
			{
				id: 'script',
				label: '1. Write & Script',
				sub: 'Python / local',
				summary: 'Writing meant context-switching between markdown, a local Python env, and matplotlib scripts.',
				details: [
					'Exploring a dataset meant spinning up a Jupyter notebook or matplotlib script outside the blog',
					'Every visual tweak meant re-running Python, tuning DPI/margins, and re-exporting',
					'Anything interactive (sliders, live data, clickable steps) died in setup friction'
				]
			},
			{
				id: 'export',
				label: '2. Static PNG',
				sub: 'Frozen image',
				summary: 'Charts landed in posts as static screenshots — frozen the minute you exported them.',
				details: [
					'No hover inspection, no live refresh, no playing with parameters',
					'Hard to keep readable on both desktop and phone screens',
					'Data pipeline drifted away from the published post'
				]
			},
			{
				id: 'pages',
				label: '3. Static Deploy',
				sub: 'Hugo / GH Pages',
				summary: 'Simple, free, and rock-solid — which is why I stuck with static HTML for years.',
				details: [
					'Hugo, Jekyll, or custom Python scripts rendered plain HTML to GitHub Pages',
					'Zero moving parts to maintain — great for plain text, painful for interactive tools',
					'Adding real interactivity meant maintaining a separate web app'
				]
			}
		]
	};

	let era = $state<Era>('now');
	let selectedId = $state<string>('render');

	const stages = $derived(STAGES[era]);
	const activeStage = $derived(stages.find((s) => s.id === selectedId) ?? stages[0]);

	function switchEra(next: Era) {
		era = next;
		selectedId = STAGES[next][0].id;
	}
</script>

<figure class="not-prose my-6 rounded-lg border border-stone-200 bg-stone-50/60 p-4 sm:p-5">
	<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
		<div class="font-mono text-xs font-semibold uppercase tracking-wider text-stone-500">
			{era === 'now' ? '2027 stack · SvelteKit 3 + Cloudflare Workers' : 'Before · static HTML + matplotlib'}
		</div>
		<span class="font-mono text-[11px] text-stone-400">click any stage</span>
	</div>

	<!-- Pipeline nodes: horizontal rail on desktop, clean vertical flow on phones -->
	<div class="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-1.5">
		{#each stages as stage, i (stage.id)}
			{const isSelected = $derived(activeStage.id === stage.id)}
			{#if i > 0}
				<div
					aria-hidden="true"
					class="flex items-center justify-center font-mono text-xs text-stone-300 select-none sm:px-0.5"
				>
					<span class="sm:hidden">↓</span>
					<span class="hidden sm:inline">→</span>
				</div>
			{/if}
			<button
				type="button"
				onclick={() => (selectedId = stage.id)}
				aria-pressed={isSelected}
				class="flex-1 cursor-pointer rounded-md border px-2.5 py-2 text-left transition-colors {isSelected
					? 'border-blue-700 bg-white shadow-2xs ring-1 ring-blue-700/15'
					: 'border-stone-200 bg-white/70 hover:border-stone-400 hover:bg-white'}"
			>
				<div
					class="font-mono text-[11.5px] font-semibold leading-tight {isSelected
						? 'text-blue-700'
						: 'text-stone-800'}"
				>
					{stage.label}
				</div>
				<div class="mt-0.5 font-mono text-[10.5px] text-stone-500">{stage.sub}</div>
			</button>
		{/each}
	</div>

	<!-- Selected stage detail panel (reserved min-height prevents layout jump when clicking nodes) -->
	<div class="mt-3.5 min-h-[126px] rounded-md border border-stone-200/90 bg-white px-3.5 py-3">
		<p class="text-[14px] font-medium leading-snug text-stone-900">{activeStage.summary}</p>
		<ul class="mt-2 space-y-1 text-[13px] leading-relaxed text-stone-600">
			{#each activeStage.details as line (line)}
				<li class="flex gap-2">
					<span class="font-mono text-stone-400">·</span>
					<span>{line}</span>
				</li>
			{/each}
		</ul>
		{#if activeStage.linkHref && activeStage.linkLabel}
			<p class="mt-2.5 font-mono text-xs">
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a
					href={resolve(activeStage.linkHref as '/data/oil')}
					class="text-blue-700 underline decoration-blue-700/35 underline-offset-2 hover:text-blue-800"
				>
					{activeStage.linkLabel}
				</a>
				<!-- eslint-enable -->
			</p>
		{/if}
	</div>

	<!-- Primary controls below the visual so mobile thumbs never obscure the diagram -->
	<div class="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/80 pt-3">
		<div class="inline-flex rounded-md border border-stone-200 bg-white p-0.5 font-mono text-xs">
			<button
				type="button"
				onclick={() => switchEra('now')}
				aria-pressed={era === 'now'}
				class="cursor-pointer rounded px-2.5 py-1 transition-colors {era === 'now'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-950'}"
			>
				2027 stack
			</button>
			<button
				type="button"
				onclick={() => switchEra('before')}
				aria-pressed={era === 'before'}
				class="cursor-pointer rounded px-2.5 py-1 transition-colors {era === 'before'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-950'}"
			>
				Before (static + matplotlib)
			</button>
		</div>

		<span class="font-mono text-[11px] text-stone-400">
			{era === 'now' ? '5 stages · interactive embeds' : '3 stages · static images only'}
		</span>
	</div>
</figure>
