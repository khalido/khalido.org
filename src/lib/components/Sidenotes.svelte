<script lang="ts">
	import { tick } from 'svelte';

	interface SidenoteItem {
		id: string;
		label: string;
		html: string;
		isLong: boolean;
		anchorTop: number;
		top: number;
	}

	let {
		articleEl,
		compact = true
	}: {
		articleEl: HTMLElement | null;
		compact?: boolean;
	} = $props();

	let railEl = $state<HTMLElement | null>(null);
	let notes = $state<SidenoteItem[]>([]);
	let pinnedIds = $state<Record<string, boolean>>({});
	let hoveredId = $state<string | null>(null);

	const clampThreshold = $derived(compact ? 85 : 175);

	function measureAndLayout() {
		if (!articleEl) return;
		const fnSection = articleEl.querySelector('section[data-footnotes]');
		if (!fnSection) {
			notes = [];
			return;
		}

		const refs = Array.from(articleEl.querySelectorAll<HTMLAnchorElement>('a[data-footnote-ref]'));
		if (!refs.length) {
			notes = [];
			return;
		}

		const railTop = railEl
			? railEl.getBoundingClientRect().top + window.scrollY
			: articleEl.getBoundingClientRect().top + window.scrollY;

		const parsed: SidenoteItem[] = [];
		for (const ref of refs) {
			const href = ref.getAttribute('href') ?? '';
			const targetId = href.replace(/^#/, '');
			if (!targetId) continue;
			const li = fnSection.querySelector<HTMLElement>(`#${CSS.escape(targetId)}`);
			if (!li) continue;

			const clone = li.cloneNode(true) as HTMLElement;
			for (const back of clone.querySelectorAll('a[data-footnote-backref]')) {
				back.remove();
			}
			const plain = (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
			const refTop = ref.getBoundingClientRect().top + window.scrollY - railTop;
			parsed.push({
				id: targetId,
				label: (ref.textContent ?? '').trim(),
				html: clone.innerHTML.trim(),
				isLong: plain.length > clampThreshold,
				anchorTop: Math.max(0, Math.round(refTop) - 2),
				top: Math.max(0, Math.round(refTop) - 2)
			});
		}

		notes = parsed;
		void resolveOverlaps();
	}

	async function resolveOverlaps() {
		await tick();
		if (!railEl || notes.length === 0) return;

		let cursorBottom = 0;
		const next = notes.map((n) => {
			const card = railEl?.querySelector<HTMLElement>(`[data-sidenote-id="${CSS.escape(n.id)}"]`);
			const height = card ? card.offsetHeight : 56;
			const placedTop = Math.max(n.anchorTop, cursorBottom);
			cursorBottom = placedTop + height + 12;
			return { ...n, top: placedTop };
		});

		const changed = next.some((n, i) => n.top !== notes[i]?.top);
		if (changed) notes = next;
	}

	function togglePin(id: string) {
		pinnedIds = { ...pinnedIds, [id]: !pinnedIds[id] };
		void resolveOverlaps();
	}

	$effect(() => {
		const root = articleEl;
		void compact;
		if (!root) return;

		measureAndLayout();

		// Wire hover/click on inline footnote refs:
		// - Desktop (lg+): hover peeks & expands the matching right-margin note in place; click pins it open
		// - Mobile (<lg): click toggles an inline Paper Mono note card right beneath the paragraph
		const onClick = (e: MouseEvent) => {
			const a = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[data-footnote-ref]');
			if (!a || !root.contains(a)) return;
			const targetId = (a.getAttribute('href') ?? '').replace(/^#/, '');
			const note = notes.find((n) => n.id === targetId);
			if (!note) return;

			e.preventDefault();

			if (window.matchMedia('(min-width: 1024px)').matches) {
				togglePin(targetId);
			} else {
				const block = a.closest('p, li, blockquote') ?? a.parentElement;
				if (!block) return;
				const existing = block.nextElementSibling;
				if (existing?.getAttribute('data-inline-sidenote') === targetId) {
					existing.remove();
					return;
				}
				const card = document.createElement('div');
				card.setAttribute('data-inline-sidenote', targetId);
				card.className =
					'my-2 rounded border-l-2 border-pink-400 bg-stone-50 px-3 py-2 font-mono text-[11.5px] leading-relaxed text-stone-600';
				card.innerHTML = `<span class="mr-1.5 font-semibold text-pink-600">${note.label}.</span>${note.html}`;
				block.insertAdjacentElement('afterend', card);
			}
		};

		const onMouseOver = (e: MouseEvent) => {
			const a = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[data-footnote-ref]');
			if (!a || !root.contains(a)) return;
			hoveredId = (a.getAttribute('href') ?? '').replace(/^#/, '');
		};

		const onMouseOut = (e: MouseEvent) => {
			const a = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[data-footnote-ref]');
			if (a) hoveredId = null;
		};

		root.addEventListener('click', onClick);
		root.addEventListener('mouseover', onMouseOver);
		root.addEventListener('mouseout', onMouseOut);

		const ro = new ResizeObserver(() => measureAndLayout());
		ro.observe(root);
		window.addEventListener('resize', measureAndLayout);
		document.fonts?.ready.then(() => measureAndLayout());

		return () => {
			root.removeEventListener('click', onClick);
			root.removeEventListener('mouseover', onMouseOver);
			root.removeEventListener('mouseout', onMouseOut);
			ro.disconnect();
			window.removeEventListener('resize', measureAndLayout);
		};
	});
</script>

{#if notes.length > 0}
	<aside
		bind:this={railEl}
		aria-label="Margin notes"
		class="relative hidden lg:block"
	>
		{#each notes as note (note.id)}
			{@const isPinned = Boolean(pinnedIds[note.id])}
			{@const isHovered = hoveredId === note.id}
			{@const isExpanded = isPinned || isHovered}
			{@const clampClass = compact ? 'line-clamp-2' : 'line-clamp-4'}
			<div
				role="note"
				data-sidenote-id={note.id}
				style:top="{note.top}px"
				onmouseenter={() => (hoveredId = note.id)}
				onmouseleave={() => {
					if (hoveredId === note.id) hoveredId = null;
				}}
				class="absolute right-0 left-0 border-l-2 pl-2.5 font-mono text-[11px] leading-[1.55] transition-all duration-150 {isHovered
					? 'z-20 -mr-2 rounded-r-md border-pink-500 bg-white/95 py-1.5 pr-2.5 text-stone-800 shadow-md ring-1 ring-stone-200/80'
					: isPinned
						? 'z-10 border-pink-500 text-stone-800'
						: 'border-stone-200 text-stone-500 hover:border-stone-400 hover:text-stone-700'}"
			>
				<div class="sidenote-content {note.isLong && !isExpanded ? clampClass : ''}">
					<span class="mr-1 font-semibold text-pink-600">{note.label}.</span>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					{@html note.html}
				</div>
				{#if note.isLong}
					<button
						type="button"
						onclick={() => togglePin(note.id)}
						class="mt-1 text-[10px] font-medium text-stone-400 underline decoration-stone-300 underline-offset-2 hover:text-stone-700"
					>
						{isPinned ? 'collapse ↑' : 'pin ↓'}
					</button>
				{/if}
			</div>
		{/each}
	</aside>
{/if}

<style>
	.sidenote-content :global(p) {
		display: inline;
		margin: 0;
	}
	.sidenote-content :global(p + p) {
		display: block;
		margin-top: 0.35rem;
	}
	.sidenote-content :global(a) {
		text-decoration: underline;
		text-decoration-color: #d6d3d1;
		text-underline-offset: 2px;
	}
	.sidenote-content :global(a:hover) {
		color: #1c1917;
		text-decoration-color: #db2777;
	}
</style>
