<script lang="ts">
	export interface TocHeading {
		depth: number;
		slug: string;
		text: string;
	}

	let {
		headings,
		mode = 'desktop'
	}: {
		headings: TocHeading[];
		mode?: 'mobile' | 'desktop';
	} = $props();

	// Keep TOC clean and two levels deep (h2 + h3)
	const filtered = $derived(headings.filter((h) => h.depth === 2 || h.depth === 3));
	const minDepth = $derived(filtered.length ? Math.min(...filtered.map((h) => h.depth)) : 2);
	let activeSlug = $state<string>('');
	let mobileOpen = $state(false);

	const activeHeading = $derived(filtered.find((h) => h.slug === activeSlug) ?? filtered[0]);

	$effect(() => {
		const list = filtered;
		if (!list.length || typeof IntersectionObserver === 'undefined') return;

		activeSlug = list[0].slug;
		const visible = new Set<string>();

		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					const id = entry.target.id;
					if (!id) continue;
					if (entry.isIntersecting) visible.add(id);
					else visible.delete(id);
				}
				if (visible.size > 0) {
					const firstVisible = list.find((h) => visible.has(h.slug));
					if (firstVisible) activeSlug = firstVisible.slug;
				}
			},
			{
				rootMargin: '-56px 0px -65% 0px',
				threshold: [0, 1]
			}
		);

		const els: Element[] = [];
		for (const h of list) {
			const el = document.getElementById(h.slug);
			if (el) {
				observer.observe(el);
				els.push(el);
			}
		}

		return () => {
			for (const el of els) observer.unobserve(el);
			observer.disconnect();
		};
	});
</script>

{#if filtered.length >= 2}
	{#if mode === 'mobile'}
		<!-- Slim sticky top bar on mobile/tablet showing current section -->
		<div class="sticky top-0 z-20 -mx-4 mb-5 border-b border-stone-200 bg-white/95 px-4 py-2 backdrop-blur-xs sm:-mx-6 sm:px-6 lg:hidden">
			<button
				type="button"
				onclick={() => (mobileOpen = !mobileOpen)}
				aria-expanded={mobileOpen}
				class="flex w-full items-center justify-between gap-2 text-left text-xs"
			>
				<span class="truncate text-stone-700">
					<span class="font-semibold uppercase tracking-wide text-stone-400">Contents</span>
					{#if activeHeading}
						<span class="mx-1.5 text-stone-300">·</span>
						<span>{activeHeading.text}</span>
					{/if}
				</span>
				<span class="shrink-0 font-mono text-stone-400">{mobileOpen ? '▲' : '▼'}</span>
			</button>

			{#if mobileOpen}
				<ul class="mt-2 max-h-[55vh] space-y-1 overflow-y-auto border-l border-stone-200 pl-3 pb-1 text-xs">
					{#each filtered as h (h.slug)}
						{@const isActive = activeSlug === h.slug}
						<li style:padding-left={`${(h.depth - minDepth) * 0.75}rem`}>
							<a
								href={`#${h.slug}`}
								onclick={() => (mobileOpen = false)}
								class="block py-1 {isActive
									? 'font-medium text-pink-600'
									: 'text-stone-600 hover:text-stone-900'}"
							>
								{h.text}
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{:else}
		<!-- Sticky right-side TOC on desktop (aside stretches full grid row height so sticky stays pinned) -->
		<aside aria-label="Table of contents" class="hidden lg:block">
			<div class="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto pr-1">
				<div class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
					On this page
				</div>
				<ul class="space-y-0.5 border-l border-stone-200 text-xs">
					{#each filtered as h (h.slug)}
						{@const isActive = activeSlug === h.slug}
						<li>
							<a
								href={`#${h.slug}`}
								style:padding-left={`${0.75 + (h.depth - minDepth) * 0.7}rem`}
								class="-ml-px block border-l-2 py-1 leading-snug transition-colors {isActive
									? 'border-pink-500 font-medium text-stone-900'
									: 'border-transparent text-stone-500 hover:border-stone-300 hover:text-stone-800'}"
							>
								{h.text}
							</a>
						</li>
					{/each}
				</ul>
			</div>
		</aside>
	{/if}
{/if}
