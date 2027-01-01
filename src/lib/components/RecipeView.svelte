<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { formatScaledQuantity, formatScaledServings } from '#lib/recipe-scale.ts';
	import type { ParsedRecipe } from '#lib/server/recipe.ts';

	interface Props {
		slug: string;
		title: string;
		servings?: string;
		parsed: ParsedRecipe;
	}

	let { slug, title, servings, parsed }: Props = $props();

	const TTL_MS = 24 * 60 * 60 * 1000;
	const MIN_SCALE = 0.5;
	const MAX_SCALE = 4;

	let scale = $state(1);
	const checkedIngs = new SvelteSet<string>();
	const checkedSteps = new SvelteSet<string>();
	let hydrated = $state(false);

	// Cook Mode state: 2–3 full section cards (Ingredients, Steps, optional Notes)
	// with horizontal snap-scroll physics + bottom thumb switcher + Screen Wake Lock.
	let cookOpen = $state(false);
	let activeCard = $state(0);
	let deckEl = $state<HTMLElement | null>(null);
	let wakeLockActive = $state(false);

	const storageKey = $derived(`khalido:recipe:v1:${slug}`);
	const totalIngredients = $derived(
		parsed.ingredientGroups.reduce((sum, g) => sum + g.items.length, 0)
	);
	const hasNotesCard = $derived(Boolean(parsed.notesHtml.trim()));
	const cards = $derived.by(() => {
		const list: Array<{ id: 'ingredients' | 'steps' | 'notes'; label: string }> = [
			{ id: 'ingredients', label: 'Ingredients' },
			{ id: 'steps', label: 'Steps' }
		];
		if (hasNotesCard) list.push({ id: 'notes', label: 'Notes' });
		return list;
	});
	const scaledServings = $derived(servings ? formatScaledServings(servings, scale) : null);
	const hasSessionState = $derived(
		scale !== 1 || checkedIngs.size > 0 || checkedSteps.size > 0
	);

	function formatScaleLabel(n: number): string {
		if (n === 0.5) return '½×';
		if (n === 1.5) return '1½×';
		if (n === 2.5) return '2½×';
		if (n === 3.5) return '3½×';
		return `${n}×`;
	}

	function stepScale(delta: number) {
		const next = Math.round((scale + delta) * 2) / 2;
		scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, next));
	}

	function toggleIng(id: string) {
		if (checkedIngs.has(id)) checkedIngs.delete(id);
		else checkedIngs.add(id);
	}

	function toggleStep(id: string) {
		if (checkedSteps.has(id)) checkedSteps.delete(id);
		else checkedSteps.add(id);
	}

	function resetSession() {
		scale = 1;
		checkedIngs.clear();
		checkedSteps.clear();
		try {
			localStorage.removeItem(storageKey);
		} catch {
			// ignore storage errors
		}
	}

	// Restore session state after mount (silent 24h expiry prevents stale ticks from last week)
	onMount(() => {
		try {
			const raw = localStorage.getItem(storageKey);
			if (raw) {
				const saved = JSON.parse(raw) as {
					scale?: number;
					checkedIngs?: string[];
					checkedSteps?: string[];
					updatedAt?: number;
				};
				if (saved.updatedAt && Date.now() - saved.updatedAt <= TTL_MS) {
					if (typeof saved.scale === 'number' && saved.scale >= MIN_SCALE && saved.scale <= MAX_SCALE) {
						scale = saved.scale;
					}
					for (const id of saved.checkedIngs ?? []) checkedIngs.add(id);
					for (const id of saved.checkedSteps ?? []) checkedSteps.add(id);
				} else {
					localStorage.removeItem(storageKey);
				}
			}
		} catch {
			// ignore corrupt/unavailable storage
		}
		hydrated = true;
	});

	// Persist edits to localStorage whenever scale or checkboxes change
	$effect(() => {
		if (!hydrated) return;
		const payload = {
			scale,
			checkedIngs: [...checkedIngs],
			checkedSteps: [...checkedSteps],
			updatedAt: Date.now()
		};
		try {
			if (payload.scale === 1 && payload.checkedIngs.length === 0 && payload.checkedSteps.length === 0) {
				localStorage.removeItem(storageKey);
			} else {
				localStorage.setItem(storageKey, JSON.stringify(payload));
			}
		} catch {
			// ignore storage quota errors
		}
	});

	// Manage Screen Wake Lock + body scroll lock while Cook Mode is open
	$effect(() => {
		if (!cookOpen) {
			wakeLockActive = false;
			return;
		}

		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';

		let sentinel: WakeLockSentinel | null = null;
		let cancelled = false;

		async function acquireWakeLock() {
			if (cancelled || !('wakeLock' in navigator)) return;
			try {
				sentinel = await navigator.wakeLock.request('screen');
				wakeLockActive = true;
				sentinel.addEventListener('release', () => {
					wakeLockActive = false;
				});
			} catch {
				wakeLockActive = false;
			}
		}

		const onVisibility = () => {
			if (document.visibilityState === 'visible' && cookOpen) {
				void acquireWakeLock();
			}
		};

		const onKeydown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				cookOpen = false;
			} else if (e.key === 'ArrowRight') {
				goToCard(activeCard + 1);
			} else if (e.key === 'ArrowLeft') {
				goToCard(activeCard - 1);
			}
		};

		void acquireWakeLock();
		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('keydown', onKeydown);

		return () => {
			cancelled = true;
			document.body.style.overflow = prevOverflow;
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('keydown', onKeydown);
			if (sentinel) {
				void sentinel.release().catch(() => {});
			}
			wakeLockActive = false;
		};
	});

	function openCookMode() {
		activeCard = 0;
		cookOpen = true;
	}

	function goToCard(idx: number) {
		const clamped = Math.max(0, Math.min(cards.length - 1, idx));
		activeCard = clamped;
		if (deckEl) {
			deckEl.scrollTo({
				left: clamped * deckEl.clientWidth,
				behavior: 'smooth'
			});
		}
	}

	function handleDeckScroll() {
		if (!deckEl || deckEl.clientWidth === 0) return;
		const idx = Math.round(deckEl.scrollLeft / deckEl.clientWidth);
		if (idx !== activeCard && idx >= 0 && idx < cards.length) {
			activeCard = idx;
		}
	}
</script>

{#if parsed.introHtml}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html parsed.introHtml}
{/if}

<!-- Compact kitchen toolbar: 0.5x scaler, live servings, reset, and Cook Mode trigger -->
<div
	class="not-prose my-3.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-y border-stone-200 py-2 font-mono text-xs text-stone-600 sm:my-4 sm:py-2.5"
>
	<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
		<div class="inline-flex items-center gap-1">
			<span class="mr-0.5 text-stone-400">scale</span>
			<button
				type="button"
				onclick={() => stepScale(-0.5)}
				disabled={scale <= MIN_SCALE}
				aria-label="Decrease recipe scale"
				class="flex h-7 w-7 items-center justify-center rounded border border-stone-200 bg-white text-stone-700 hover:border-stone-400 hover:text-stone-950 disabled:opacity-35"
			>
				−
			</button>
			<span
				class="min-w-[2.25rem] text-center {scale !== 1
					? 'font-semibold text-blue-700'
					: 'text-stone-900'}"
			>
				{formatScaleLabel(scale)}
			</span>
			<button
				type="button"
				onclick={() => stepScale(0.5)}
				disabled={scale >= MAX_SCALE}
				aria-label="Increase recipe scale"
				class="flex h-7 w-7 items-center justify-center rounded border border-stone-200 bg-white text-stone-700 hover:border-stone-400 hover:text-stone-950 disabled:opacity-35"
			>
				+
			</button>
		</div>

		{#if scaledServings}
			<span class="text-stone-300">·</span>
			<span class={scale !== 1 ? 'text-stone-900' : 'text-stone-600'}>
				serves {scaledServings}
			</span>
		{/if}
	</div>

	<div class="flex items-center gap-2.5">
		{#if hasSessionState}
			<button
				type="button"
				onclick={resetSession}
				class="text-stone-400 underline decoration-stone-300 underline-offset-2 hover:text-stone-800"
			>
				reset
			</button>
		{/if}
		{#if parsed.canUseCookMode}
			<button
				type="button"
				onclick={openCookMode}
				class="inline-flex items-center gap-1.5 rounded bg-stone-900 px-3 py-1.5 font-mono text-xs font-medium text-white transition-colors hover:bg-stone-700"
			>
				<span aria-hidden="true">▶</span>
				<span>Cook</span>
			</button>
		{/if}
	</div>
</div>

<!-- Ingredient & Spice groups with tap-to-check and live leading-quantity scaling -->
{#each parsed.ingredientGroups as group, gi (group.id)}
	{#if group.level === 2}
		<h2
			id={group.id}
			class={gi === 0 ? '!mt-3 !mb-1.5 sm:!mt-4 sm:!mb-2' : '!mt-5 !mb-1.5 sm:!mt-6 sm:!mb-2'}
		>
			{group.title}<a class="heading-anchor" href={`#${group.id}`} aria-label={`Link to ${group.title}`}>#</a>
		</h2>
	{:else}
		<h3 id={group.id} class="!mt-4 !mb-1.5 sm:!mt-5 sm:!mb-2">
			{group.title}<a class="heading-anchor" href={`#${group.id}`} aria-label={`Link to ${group.title}`}>#</a>
		</h3>
	{/if}

	{#if group.introHtml}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html group.introHtml}
	{/if}

	{#if group.items.length > 0}
		<ul class="not-prose my-1.5 space-y-1 sm:my-2 sm:space-y-1.5">
			{#each group.items as item (item.id)}
				{const checked = $derived(checkedIngs.has(item.id))}
				{const scaledQty = $derived(item.quantity ? formatScaledQuantity(item.quantity, scale) : null)}
				<li class="flex items-start gap-2.5 text-[16px] leading-[1.52] text-stone-800 sm:text-[17px] sm:leading-[1.6]">
					<button
						type="button"
						role="checkbox"
						aria-checked={checked}
						aria-label={`Mark ${item.plainText}`}
						onclick={() => toggleIng(item.id)}
						class="mt-[4px] flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors sm:mt-[5px] {checked
							? 'border-stone-500 bg-stone-500 text-white'
							: 'border-stone-300 bg-white hover:border-stone-500'}"
					>
						{#if checked}
							<svg class="h-3 w-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M2.5 6.5L5 9L9.5 3.5" stroke-linecap="round" stroke-linejoin="round" />
							</svg>
						{/if}
					</button>
					<span class="recipe-inline min-w-0 flex-1 {checked ? 'text-stone-400 line-through' : ''}">
						{#if scaledQty !== null}
							<span
								class={scale !== 1 && !checked
									? 'rounded bg-yellow-100 px-1 font-mono text-[0.92em] font-semibold text-stone-950'
									: ''}
							>
								{scaledQty}
							</span>
						{/if}
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						{@html item.htmlRest}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
{/each}

<!-- Steps sections with quiet tap-to-mark-done on each step number -->
{#each parsed.stepsSections as sec (sec.id)}
	{#if sec.level === 2}
		<h2 id={sec.id} class="!mt-5 !mb-1.5 sm:!mt-6 sm:!mb-2">
			{sec.title}<a class="heading-anchor" href={`#${sec.id}`} aria-label={`Link to ${sec.title}`}>#</a>
		</h2>
	{:else}
		<h3 id={sec.id} class="!mt-4 !mb-1.5 sm:!mt-5 sm:!mb-2">
			{sec.title}<a class="heading-anchor" href={`#${sec.id}`} aria-label={`Link to ${sec.title}`}>#</a>
		</h3>
	{/if}

	{#each sec.blocks as block, bi (bi)}
		{#if block.type === 'step'}
			{const step = $derived(block.step)}
			{const done = $derived(checkedSteps.has(step.id))}
			<div class="not-prose my-2 flex items-start gap-2.5 text-[16px] leading-[1.58] text-stone-800 sm:my-2.5 sm:gap-3 sm:text-[17px] sm:leading-[1.65]">
				<button
					type="button"
					role="checkbox"
					aria-checked={done}
					aria-label={`Mark step ${step.index} done`}
					onclick={() => toggleStep(step.id)}
					class="mt-[2px] flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs transition-colors sm:mt-[3px] {done
						? 'border-stone-500 bg-stone-500 text-white'
						: 'border-stone-300 bg-stone-50 text-stone-600 hover:border-stone-500 hover:text-stone-900'}"
				>
					{done ? '✓' : step.index}
				</button>
				<div class="recipe-inline min-w-0 flex-1 {done ? 'text-stone-400 line-through' : ''}">
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					{@html step.html}
				</div>
			</div>
		{:else}
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			{@html block.html}
		{/if}
	{/each}
{/each}

{#if parsed.notesHtml}
	<div class="recipe-notes">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html parsed.notesHtml}
	</div>
{/if}

{#if parsed.footnotesHtml}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html parsed.footnotesHtml}
{/if}

<!-- Full-screen phone-friendly Cook Mode (100dvh, Wake Lock, 2-3 swipeable section cards) -->
{#if cookOpen}
	<div
		role="dialog"
		aria-modal="true"
		aria-label={`Cook mode: ${title}`}
		class="not-prose fixed inset-0 z-50 flex h-dvh flex-col bg-white text-stone-900"
	>
		<!-- Compact top bar -->
		<div class="flex shrink-0 items-center justify-between gap-2 border-b border-yellow-200/90 bg-yellow-100 px-4 py-2">
			<div class="flex min-w-0 items-center gap-2">
				<span class="truncate text-sm font-semibold text-stone-950">{title}</span>
				{#if wakeLockActive}
					<span class="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-emerald-700">
						<span class="h-1.5 w-1.5 rounded-full bg-emerald-600"></span>
						awake
					</span>
				{/if}
			</div>

			<div class="flex shrink-0 items-center gap-2 font-mono text-xs">
				{#if hasSessionState}
					<button
						type="button"
						onclick={resetSession}
						class="px-1.5 py-1 text-stone-500 underline decoration-stone-400/60 underline-offset-2 hover:text-stone-900"
					>
						reset
					</button>
				{/if}
				<button
					type="button"
					onclick={() => (cookOpen = false)}
					class="rounded border border-stone-300 bg-white px-2.5 py-1 text-stone-700 hover:text-stone-950"
				>
					done
				</button>
			</div>
		</div>

		<!-- Horizontal snap-scroll section deck: Ingredients | Steps | (Notes) -->
		<div
			bind:this={deckEl}
			onscroll={handleDeckScroll}
			class="flex flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
		>
			<!-- Card 1: Ingredients & Spices (shopping & prep checklist) -->
			<section class="w-full shrink-0 snap-start overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-5">
				<div class="mx-auto max-w-xl">
					<div class="flex items-center justify-between gap-2 border-b border-stone-200 pb-2.5">
						<div>
							<h2 class="text-base font-bold text-stone-950">
								Ingredients &amp; Spices
							</h2>
							{#if scaledServings}
								<div class="font-mono text-[11px] text-stone-500">
									serves {scaledServings}
								</div>
							{/if}
						</div>
						<div class="inline-flex items-center gap-1 font-mono text-xs">
							<button
								type="button"
								onclick={() => stepScale(-0.5)}
								disabled={scale <= MIN_SCALE}
								aria-label="Decrease scale"
								class="flex h-8 w-8 items-center justify-center rounded border border-stone-200 bg-white text-stone-700 disabled:opacity-35"
							>
								−
							</button>
							<span class="min-w-[2.4rem] text-center font-semibold {scale !== 1 ? 'text-blue-700' : 'text-stone-900'}">
								{formatScaleLabel(scale)}
							</span>
							<button
								type="button"
								onclick={() => stepScale(0.5)}
								disabled={scale >= MAX_SCALE}
								aria-label="Increase scale"
								class="flex h-8 w-8 items-center justify-center rounded border border-stone-200 bg-white text-stone-700 disabled:opacity-35"
							>
								+
							</button>
						</div>
					</div>

					<div class="mt-2.5 space-y-4">
						{#each parsed.ingredientGroups as group (group.id)}
							<div>
								{#if parsed.ingredientGroups.length > 1}
									<h3 class="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-stone-500">
										{group.title}
									</h3>
								{/if}
								<ul class="divide-y divide-stone-100">
									{#each group.items as item (item.id)}
										{const checked = $derived(checkedIngs.has(item.id))}
										{const scaledQty = $derived(item.quantity ? formatScaledQuantity(item.quantity, scale) : null)}
										<li>
											<label class="flex cursor-pointer items-start gap-2.5 py-2 text-[16px] leading-snug sm:text-[17px]">
												<input
													type="checkbox"
													checked={checked}
													onchange={() => toggleIng(item.id)}
													aria-label={`Mark ${item.plainText}`}
													class="peer sr-only"
												/>
												<span
													aria-hidden="true"
													class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[11px] peer-focus-visible:ring-2 peer-focus-visible:ring-stone-400 {checked
														? 'border-stone-500 bg-stone-500 text-white'
														: 'border-stone-300 bg-white'}"
												>
													{#if checked}✓{/if}
												</span>
												<span class="recipe-inline min-w-0 flex-1 {checked ? 'text-stone-400 line-through' : 'text-stone-900'}">
													{#if scaledQty !== null}
														<span class={scale !== 1 && !checked ? 'rounded bg-yellow-100 px-1 font-mono text-[0.92em] font-semibold text-stone-950' : ''}>
															{scaledQty}
														</span>
													{/if}
													<!-- eslint-disable-next-line svelte/no-at-html-tags -->
													{@html item.htmlRest}
												</span>
											</label>
										</li>
									{/each}
								</ul>
							</div>
						{/each}
					</div>
				</div>
			</section>

			<!-- Card 2: All Cooking Steps in one scrollable card -->
			<section class="w-full shrink-0 snap-start overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-5">
				<div class="mx-auto max-w-xl">
					<div class="flex items-baseline justify-between gap-2 border-b border-stone-200 pb-2">
						<h2 class="text-base font-bold text-stone-950">Steps</h2>
						<span class="font-mono text-[11px] text-stone-400">
							{checkedSteps.size}/{parsed.steps.length} done
						</span>
					</div>

					<div class="mt-2 space-y-3">
						{#each parsed.stepsSections as sec, si (sec.id)}
							<div>
								{#if parsed.stepsSections.length > 1 || si > 0}
									<h3 class="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-stone-500">
										{sec.title}
									</h3>
								{/if}
								<div class="divide-y divide-stone-100">
									{#each sec.blocks as block, bi (bi)}
										{#if block.type === 'step'}
											{const step = $derived(block.step)}
											{const done = $derived(checkedSteps.has(step.id))}
											<label class="flex cursor-pointer items-start gap-3 py-2.5 text-[17px] leading-[1.55] sm:text-[18px]">
												<input
													type="checkbox"
													checked={done}
													onchange={() => toggleStep(step.id)}
													aria-label={`Mark step ${step.index} done`}
													class="peer sr-only"
												/>
												<span
													aria-hidden="true"
													class="mt-0.5 flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-stone-400 {done
														? 'border-stone-500 bg-stone-500 text-white'
														: 'border-stone-300 bg-stone-50 text-stone-700'}"
												>
													{done ? '✓' : step.index}
												</span>
												<span class="recipe-inline min-w-0 flex-1 {done ? 'text-stone-400 line-through' : 'text-stone-900'}">
													<!-- eslint-disable-next-line svelte/no-at-html-tags -->
													{@html step.html}
												</span>
											</label>
										{:else}
											<div class="recipe-inline py-2 text-[15px] leading-relaxed text-stone-600">
												<!-- eslint-disable-next-line svelte/no-at-html-tags -->
												{@html block.html}
											</div>
										{/if}
									{/each}
								</div>
							</div>
						{/each}
					</div>
				</div>
			</section>

			<!-- Optional Card 3: Notes & tips -->
			{#if hasNotesCard}
				<section class="w-full shrink-0 snap-start overflow-y-auto px-4 py-3.5 sm:px-6 sm:py-5">
					<div class="mx-auto max-w-xl">
						<div class="cook-notes text-[16px] leading-[1.58] text-stone-800">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -->
							{@html parsed.notesHtml}
							{#if parsed.footnotesHtml}
								<div class="mt-5 border-t border-stone-200 pt-3 text-sm text-stone-600">
									<!-- eslint-disable-next-line svelte/no-at-html-tags -->
									{@html parsed.footnotesHtml}
								</div>
							{/if}
						</div>
					</div>
				</section>
			{/if}
		</div>

		<!-- Bottom thumb section switcher (1-tap jump or swipe between section cards) -->
		<nav
			aria-label="Recipe sections"
			class="shrink-0 border-t border-stone-200 bg-stone-50/95 px-3 py-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
		>
			<div class="mx-auto flex max-w-xl items-center gap-1.5">
				{#each cards as card, idx (card.id)}
					{const active = $derived(activeCard === idx)}
					<button
						type="button"
						onclick={() => goToCard(idx)}
						aria-current={active ? 'page' : undefined}
						class="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 font-mono text-xs font-medium transition-colors {active
							? 'bg-stone-900 text-white'
							: 'border border-stone-200 bg-white text-stone-600 hover:border-stone-400 hover:text-stone-900'}"
					>
						<span>{card.label}</span>
						{#if card.id === 'ingredients' && checkedIngs.size > 0}
							<span class={active ? 'text-stone-300' : 'text-stone-400'}>
								{checkedIngs.size}/{totalIngredients}
							</span>
						{:else if card.id === 'steps' && checkedSteps.size > 0}
							<span class={active ? 'text-stone-300' : 'text-stone-400'}>
								{checkedSteps.size}/{parsed.steps.length}
							</span>
						{/if}
					</button>
				{/each}
			</div>
		</nav>
	</div>
{/if}

<style>
	.recipe-inline :global(a) {
		color: #1d4ed8;
		text-decoration: underline;
		text-decoration-color: rgba(29, 78, 216, 0.35);
		text-underline-offset: 3px;
	}
	.recipe-inline :global(a[data-footnote-ref]) {
		text-decoration: none;
	}
	.recipe-inline :global(ul),
	.recipe-inline :global(ol) {
		margin-top: 0.25rem;
		padding-left: 1.15rem;
		list-style-type: disc;
		font-size: 0.94em;
		color: #57534e;
	}
	.recipe-inline :global(li) {
		margin-top: 0.12rem;
	}
	.recipe-notes :global(h2) {
		margin-top: 1.25rem;
		margin-bottom: 0.4rem;
	}
	.cook-notes :global(h2) {
		font-size: 1rem;
		font-weight: 700;
		color: #0c0a09;
		padding-bottom: 0.5rem;
		border-bottom: 1px solid #e7e5e4;
		margin-bottom: 0.75rem;
	}
	.cook-notes :global(.heading-anchor) {
		display: none;
	}
	.cook-notes :global(ul) {
		list-style-type: disc;
		padding-left: 1.15rem;
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}
	.cook-notes :global(ul ul) {
		margin-top: 0.35rem;
		color: #57534e;
		font-size: 0.95em;
	}
	.cook-notes :global(a) {
		color: #1d4ed8;
		text-decoration: underline;
		text-decoration-color: rgba(29, 78, 216, 0.35);
		text-underline-offset: 3px;
	}
	.cook-notes :global(section[data-footnotes] h2) {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: #78716c;
		border: 0;
		padding-bottom: 0;
		margin-bottom: 0.35rem;
	}
	.cook-notes :global(section[data-footnotes] ol) {
		list-style-type: decimal;
		padding-left: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
</style>
