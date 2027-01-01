<script lang="ts">
	export interface TocHeading {
		depth: number;
		slug: string;
		text: string;
	}

	let {
		headings,
		mode = 'desktop',
		breakpoint = 'lg',
		compactOnScroll = true
	}: {
		headings: TocHeading[];
		mode?: 'mobile' | 'desktop';
		breakpoint?: 'lg' | 'xl';
		compactOnScroll?: boolean;
	} = $props();

	// Keep TOC clean and two levels deep (h2 + h3)
	const filtered = $derived(headings.filter((h) => h.depth === 2 || h.depth === 3));
	const minDepth = $derived(filtered.length ? Math.min(...filtered.map((h) => h.depth)) : 2);
	let activeSlug = $state<string>('');
	let mobileOpen = $state(false);
	let scrolled = $state(false);
	let expanded = $state(false);

	const activeIdx = $derived.by(() => {
		const idx = filtered.findIndex((h) => h.slug === activeSlug);
		return idx >= 0 ? idx : 0;
	});

	const activeHeading = $derived(filtered[activeIdx] ?? filtered[0]);

	// Compact long TOCs (>5 items) when scrolled down; hover/focus smoothly expands full TOC
	const isCompact = $derived(
		mode === 'desktop' && compactOnScroll && filtered.length > 5 && scrolled && !expanded
	);

	const visibleSlice = $derived.by(() => {
		if (!isCompact) {
			return { items: filtered, hiddenAbove: 0, hiddenBelow: 0 };
		}
		const start = Math.max(0, Math.min(activeIdx - 1, filtered.length - 4));
		const end = Math.min(filtered.length, start + 4);
		return {
			items: filtered.slice(start, end),
			hiddenAbove: start,
			hiddenBelow: filtered.length - end
		};
	});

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

		const onScroll = () => {
			scrolled = window.scrollY > 220;
		};
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });

		return () => {
			for (const el of els) observer.unobserve(el);
			observer.disconnect();
			window.removeEventListener('scroll', onScroll);
		};
	});

	const mobileVisibilityClass = $derived(breakpoint === 'xl' ? 'xl:hidden' : 'lg:hidden');
	const desktopVisibilityClass = $derived(breakpoint === 'xl' ? 'hidden xl:block' : 'hidden lg:block');
</script>

{#if filtered.length >= 2}
	{#if mode === 'mobile'}
		<!-- Slim sticky top bar on mobile/tablet showing current section (below sticky h-13 site header) -->
		<div
			class="sticky top-13 z-20 -mx-4 mb-5 border-b border-stone-200 bg-white/95 px-4 py-2 backdrop-blur-xs sm:-mx-6 sm:px-6 {mobileVisibilityClass}"
		>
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
						{const isActive = $derived(activeSlug === h.slug)}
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
		<!-- Sticky desktop TOC (shrinks to nearby window on scroll, expands smoothly on hover/focus) -->
		<aside
			aria-label="Table of contents"
			class={desktopVisibilityClass}
			onmouseenter={() => (expanded = true)}
			onmouseleave={() => (expanded = false)}
			onfocusin={() => (expanded = true)}
			onfocusout={() => (expanded = false)}
		>
			<div class="sticky top-[4.75rem] max-h-[calc(100vh-5.5rem)] overflow-y-auto pr-1">
				<div class="mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
					<span>On this page</span>
					{#if isCompact}
						<span class="font-mono text-[10px] font-normal normal-case text-stone-400">hover</span>
					{/if}
				</div>
				{#if visibleSlice.hiddenAbove > 0}
					<div class="mb-1 pl-3 font-mono text-[10px] text-stone-400">
						↑ {visibleSlice.hiddenAbove} more
					</div>
				{/if}
				<ul class="space-y-0.5 border-l border-stone-200 text-xs">
					{#each visibleSlice.items as h (h.slug)}
						{const isActive = $derived(activeSlug === h.slug)}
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
				{#if visibleSlice.hiddenBelow > 0}
					<div class="mt-1 pl-3 font-mono text-[10px] text-stone-400">
						↓ {visibleSlice.hiddenBelow} more
					</div>
				{/if}
			</div>
		</aside>
	{/if}
{/if}
