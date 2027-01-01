<script lang="ts">
	import { resolve } from '$app/paths';

	export type StreamFilterKey = 'all' | 'posts' | 'notes' | 'books' | 'recipes';

	let { active }: { active: StreamFilterKey } = $props();

	const FILTER_LINKS: Array<{ key: StreamFilterKey; label: string; href: string }> = [
		{ key: 'all', label: 'All', href: resolve('/') },
		{ key: 'posts', label: 'Posts', href: resolve('/posts') },
		{ key: 'notes', label: 'Notes', href: resolve('/notes') },
		{ key: 'books', label: 'Books', href: resolve('/books') },
		{ key: 'recipes', label: 'Recipes', href: resolve('/recipes') }
	];
</script>

<nav aria-label="Filter stream" class="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs">
	{#each FILTER_LINKS as tab (tab.key)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<a
			href={tab.href}
			aria-current={active === tab.key ? 'page' : undefined}
			class={active === tab.key
				? 'font-semibold text-stone-900 underline decoration-stone-400 underline-offset-4'
				: 'text-stone-400 transition-colors hover:text-stone-800'}
		>
			{tab.label}
		</a>
		<!-- eslint-enable -->
	{/each}
</nav>
