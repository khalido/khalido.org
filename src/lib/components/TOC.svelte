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

	const filtered = $derived(headings.filter((h) => h.depth >= 2 && h.depth <= 4));
	const minDepth = $derived(filtered.length ? Math.min(...filtered.map((h) => h.depth)) : 2);
	let activeSlug = $state<string>('');

	$effect(() => {
		if (mode !== 'desktop') return;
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
				rootMargin: '-64px 0px -65% 0px',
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

{#if filtered.length >= 3}
	{#if mode === 'mobile'}
		<details class="mb-6 rounded-lg border border-stone-200 bg-stone-50/70 px-4 py-2.5 text-sm lg:hidden">
			<summary class="cursor-pointer font-medium text-stone-700 select-none">On this page</summary>
			<ul class="mt-2.5 space-y-1 border-l border-stone-200 pl-3 text-xs">
				{#each filtered as h (h.slug)}
					<li style:padding-left={`${(h.depth - minDepth) * 0.75}rem`}>
						<a href={`#${h.slug}`} class="block py-0.5 text-stone-600 hover:text-stone-900">
							{h.text}
						</a>
					</li>
				{/each}
			</ul>
		</details>
	{:else}
		<aside aria-label="Table of contents" class="hidden lg:block">
			<div class="sticky top-8 max-h-[calc(100vh-4rem)] overflow-y-auto pr-1">
				<div class="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
					On this page
				</div>
				<ul class="space-y-1 border-l border-stone-200 text-xs">
					{#each filtered as h (h.slug)}
						{@const isActive = activeSlug === h.slug}
						<li>
							<a
								href={`#${h.slug}`}
								style:padding-left={`${0.75 + (h.depth - minDepth) * 0.65}rem`}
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
