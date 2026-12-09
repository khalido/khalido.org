<script lang="ts">
	import { resolve } from '$app/paths';

	let pingResult = $state<string | null>(null);
	let pinging = $state(false);

	async function runPing() {
		pinging = true;
		try {
			const res = await fetch('/api/ping');
			const data = await res.json();
			pingResult = JSON.stringify(data, null, 2);
		} catch (err) {
			pingResult = err instanceof Error ? err.message : String(err);
		} finally {
			pinging = false;
		}
	}
</script>

<div class="space-y-8">
	<section>
		<h1 class="text-2xl font-bold tracking-tight text-stone-900">
			SvelteKit 3 + Cloudflare Workers — Decision Gate
		</h1>
		<p class="mt-2 text-sm text-stone-600">
			Five-route verification spike before porting all posts, drawers, and tools.
		</p>
	</section>

	<section class="grid gap-3 sm:grid-cols-2">
		<a
			href={resolve('/posts/[slug]', { slug: 'aws-summit-sydney-2026' })}
			class="block rounded-lg border border-stone-200 p-4 transition hover:border-stone-400"
		>
			<div class="text-xs font-medium uppercase tracking-wide text-stone-400">1. Post + .md twin</div>
			<div class="mt-1 font-semibold text-stone-900">AWS Summit 2026 Sydney</div>
			<p class="mt-1 text-xs text-stone-600">
				Prerendered Sätteri + Shiki HTML, headings/TOC, soft breaks, and <code>.md</code> twin (drafts excluded).
			</p>
		</a>

		<a
			href={resolve('/posts/coderunner')}
			class="block rounded-lg border border-stone-200 p-4 transition hover:border-stone-400"
		>
			<div class="text-xs font-medium uppercase tracking-wide text-stone-400">2. Interactive post</div>
			<div class="mt-1 font-semibold text-stone-900">Live CodeRunner + :::ai</div>
			<p class="mt-1 text-xs text-stone-600">
				Single Sätteri pipeline for <code>:::ai</code> prose + interactive Svelte <code>CodeRunner</code> blocks.
			</p>
		</a>

		<a
			href={resolve('/data/oil')}
			class="block rounded-lg border border-stone-200 p-4 transition hover:border-stone-400"
		>
			<div class="text-xs font-medium uppercase tracking-wide text-stone-400">3. Data story + JSON</div>
			<div class="mt-1 font-semibold text-stone-900">Oil Prices (/data/oil)</div>
			<p class="mt-1 text-xs text-stone-600">
				Tests slashless <code>/data/oil</code> coexisting with <code>/data/oil/prices.json</code> + fixed 30-day chart.
			</p>
		</a>

		<a
			href={resolve('/tools/transcribe')}
			class="block rounded-lg border border-stone-200 p-4 transition hover:border-stone-400"
		>
			<div class="text-xs font-medium uppercase tracking-wide text-stone-400">4. Heavy WASM tool</div>
			<div class="mt-1 font-semibold text-stone-900">Browser Transcribe</div>
			<p class="mt-1 text-xs text-stone-600">
				Real multi-engine ASR with CDN <code>wasmPaths</code> (zero &gt;25 MiB static assets).
			</p>
		</a>
	</section>

	<section class="rounded-lg border border-stone-200 p-4">
		<div class="flex items-center justify-between gap-4">
			<div>
				<div class="text-xs font-medium uppercase tracking-wide text-stone-400">5. Dynamic Worker route</div>
				<div class="mt-0.5 font-semibold text-stone-900"><code>GET /api/ping</code></div>
			</div>
			<button
				type="button"
				onclick={runPing}
				disabled={pinging}
				class="rounded-md bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700 disabled:opacity-50"
			>
				{pinging ? 'Pinging…' : 'Ping Worker'}
			</button>
		</div>
		{#if pingResult}
			<pre class="mt-3 overflow-x-auto rounded bg-stone-50 p-3 text-xs text-stone-800">{pingResult}</pre>
		{/if}
	</section>
</div>
