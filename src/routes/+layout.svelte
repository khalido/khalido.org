<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<title>khalido.org</title>
</svelte:head>

<div class="mx-auto min-h-screen max-w-4xl px-4 py-8 sm:px-6">
	<header class="mb-8 flex flex-wrap items-baseline justify-between gap-4 border-b border-stone-200 pb-4">
		<a href={resolve('/')} class="text-lg font-semibold tracking-tight text-stone-900 no-underline hover:text-stone-600">
			khalido.org
			<span class="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
				sk3 preview
			</span>
		</a>
		<nav class="flex flex-wrap gap-4 text-sm text-stone-600">
			<a href={resolve('/posts/[slug]', { slug: 'aws-summit-sydney-2026' })} class="hover:text-stone-900">Post</a>
			<a href={resolve('/posts/coderunner')} class="hover:text-stone-900">CodeRunner</a>
			<a href={resolve('/data/oil')} class="hover:text-stone-900">Oil Data</a>
			<a href={resolve('/tools/transcribe')} class="hover:text-stone-900">Transcribe</a>
		</nav>
	</header>

	<main>
		{@render children()}
	</main>

	<footer class="mt-16 border-t border-stone-200 pt-6 text-xs text-stone-500">
		SvelteKit 3 + Cloudflare Workers Decision Gate preview · khalido.org
	</footer>
</div>
