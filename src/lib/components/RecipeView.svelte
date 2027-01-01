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

	// Cook Mode state (full-screen 100dvh overlay + Wake Lock + Ingredients peek)
	let cookOpen = $state(false);
	let peekIngredients = $state(false);
	let activeCard = $state(0);
	let deckEl = $state<HTMLElement | null>(null);
	let wakeLockActive = $state(false);

	const storageKey = $derived(`khalido:recipe:v1:${slug}`);
	const totalCards = $derived(1 + parsed.steps.length);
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
				if (peekIngredients) peekIngredients = false;
				else cookOpen = false;
			} else if (!peekIngredients && e.key === 'ArrowRight') {
				goToCard(activeCard + 1);
			} else if (!peekIngredients && e.key === 'ArrowLeft') {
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
		peekIngredients = false;
		cookOpen = true;
	}

	function goToCard(idx: number) {
		const clamped = Math.max(0, Math.min(totalCards - 1, idx));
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
		if (idx !== activeCard && idx >= 0 && idx < totalCards) {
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
	class="not-prose my-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-stone-200 py-2.5 font-mono text-xs text-stone-600"
>
	<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
		<div class="inline-flex items-center gap-1">
			<span class="mr-1 text-stone-400">scale</span>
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
				class="min-w-[2.5rem] text-center {scale !== 1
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

	<div class="flex items-center gap-3">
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
{#each parsed.ingredientGroups as group (group.id)}
	{#if group.level === 2}
		<h2 id={group.id}>
			{group.title}<a class="heading-anchor" href={`#${group.id}`} aria-label={`Link to ${group.title}`}>#</a>
		</h2>
	{:else}
		<h3 id={group.id}>
			{group.title}<a class="heading-anchor" href={`#${group.id}`} aria-label={`Link to ${group.title}`}>#</a>
		</h3>
	{/if}

	{#if group.introHtml}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html group.introHtml}
	{/if}

	{#if group.items.length > 0}
		<ul class="not-prose my-3 space-y-1.5">
			{#each group.items as item (item.id)}
				{const checked = $derived(checkedIngs.has(item.id))}
				{const scaledQty = $derived(item.quantity ? formatScaledQuantity(item.quantity, scale) : null)}
				<li class="flex items-start gap-2.5 text-[17px] leading-[1.6] text-stone-800">
					<button
						type="button"
						role="checkbox"
						aria-checked={checked}
						aria-label={`Mark ${item.plainText}`}
						onclick={() => toggleIng(item.id)}
						class="mt-[5px] flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors {checked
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
		<h2 id={sec.id}>
			{sec.title}<a class="heading-anchor" href={`#${sec.id}`} aria-label={`Link to ${sec.title}`}>#</a>
		</h2>
	{:else}
		<h3 id={sec.id}>
			{sec.title}<a class="heading-anchor" href={`#${sec.id}`} aria-label={`Link to ${sec.title}`}>#</a>
		</h3>
	{/if}

	{#each sec.blocks as block, bi (bi)}
		{#if block.type === 'step'}
			{const step = $derived(block.step)}
			{const done = $derived(checkedSteps.has(step.id))}
			<div class="not-prose my-2.5 flex items-start gap-3 text-[17px] leading-[1.65] text-stone-800">
				<button
					type="button"
					role="checkbox"
					aria-checked={done}
					aria-label={`Mark step ${step.index} done`}
					onclick={() => toggleStep(step.id)}
					class="mt-[3px] flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs transition-colors {done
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
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html parsed.notesHtml}
{/if}

{#if parsed.footnotesHtml}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html parsed.footnotesHtml}
{/if}

<!-- Full-screen phone-friendly Cook Mode (100dvh, Wake Lock, swipeable cards, Ingredients peek) -->
{#if cookOpen}
	<div
		role="dialog"
		aria-modal="true"
		aria-label={`Cook mode: ${title}`}
		class="not-prose fixed inset-0 z-50 flex h-dvh flex-col bg-white text-stone-900"
	>
		<!-- Top bar -->
		<div class="flex shrink-0 items-center justify-between gap-2 border-b border-yellow-200/90 bg-yellow-100 px-4 py-2.5">
			<div class="flex min-w-0 items-center gap-2">
				<span class="truncate font-semibold text-stone-950">{title}</span>
				{#if wakeLockActive}
					<span class="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-emerald-700">
						<span class="h-1.5 w-1.5 rounded-full bg-emerald-600"></span>
						awake
					</span>
				{/if}
			</div>

			<div class="flex shrink-0 items-center gap-2 font-mono text-xs">
				{#if activeCard > 0}
					<button
						type="button"
						onclick={() => (peekIngredients = !peekIngredients)}
						class="rounded border border-yellow-300 bg-yellow-50 px-2.5 py-1 text-stone-800 hover:bg-white"
					>
						{peekIngredients ? 'hide list' : 'ingredients'}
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

		<!-- Optional Ingredients peek overlay while on a step card -->
		{#if peekIngredients && activeCard > 0}
			<div class="flex-1 overflow-y-auto bg-stone-50/80 px-5 py-5">
				<div class="mx-auto max-w-xl space-y-5">
					<div class="flex items-center justify-between border-b border-stone-200 pb-2 font-mono text-xs text-stone-500">
						<span>
							Ingredients · {formatScaleLabel(scale)}{scaledServings ? ` (serves ${scaledServings})` : ''}
						</span>
						<button
							type="button"
							onclick={() => (peekIngredients = false)}
							class="text-blue-700 hover:underline"
						>
							back to step {activeCard} →
						</button>
					</div>

					{#each parsed.ingredientGroups as group (group.id)}
						<div>
							<h3 class="mb-2 font-mono text-xs font-semibold uppercase tracking-wider text-stone-500">
								{group.title}
							</h3>
							<ul class="space-y-2">
								{#each group.items as item (item.id)}
									{const checked = $derived(checkedIngs.has(item.id))}
									{const scaledQty = $derived(item.quantity ? formatScaledQuantity(item.quantity, scale) : null)}
									<li>
										<button
											type="button"
											role="checkbox"
											aria-checked={checked}
											onclick={() => toggleIng(item.id)}
											class="flex min-h-10 w-full items-start gap-3 rounded-md px-1 py-1 text-left text-[17px] leading-snug"
										>
											<span
												class="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded border {checked
													? 'border-stone-500 bg-stone-500 text-white'
													: 'border-stone-300 bg-white'}"
											>
												{#if checked}✓{/if}
											</span>
											<span class="recipe-inline flex-1 {checked ? 'text-stone-400 line-through' : 'text-stone-900'}">
												{#if scaledQty !== null}
													<span class={scale !== 1 && !checked ? 'rounded bg-yellow-100 px-1 font-mono font-semibold' : ''}>
														{scaledQty}
													</span>
												{/if}
												<!-- eslint-disable-next-line svelte/no-at-html-tags -->
												{@html item.htmlRest}
											</span>
										</button>
									</li>
								{/each}
							</ul>
						</div>
					{/each}
				</div>
			</div>
		{:else}
			<!-- Horizontal snap-scroll card deck: Card 0 = Ingredients & Spices, Cards 1..N = Steps -->
			<div
				bind:this={deckEl}
				onscroll={handleDeckScroll}
				class="flex flex-1 snap-x snap-mandatory overflow-x-auto"
			>
				<!-- Card 0: Ingredients & Spices checklist -->
				<section class="w-full shrink-0 snap-start overflow-y-auto px-5 py-6 sm:px-8">
					<div class="mx-auto max-w-xl space-y-5">
						<div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
							<div>
								<div class="font-mono text-xs uppercase tracking-wider text-stone-400">Prep &amp; Shopping</div>
								<h2 class="mt-0.5 text-xl font-bold text-stone-950">Ingredients &amp; Spices</h2>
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
								<span class="min-w-[2.5rem] text-center font-semibold {scale !== 1 ? 'text-blue-700' : 'text-stone-900'}">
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

						{#each parsed.ingredientGroups as group (group.id)}
							<div>
								{#if parsed.ingredientGroups.length > 1}
									<h3 class="mb-2 font-mono text-xs font-semibold uppercase tracking-wider text-stone-500">
										{group.title}
									</h3>
								{/if}
								<ul class="divide-y divide-stone-100">
									{#each group.items as item (item.id)}
										{const checked = $derived(checkedIngs.has(item.id))}
										{const scaledQty = $derived(item.quantity ? formatScaledQuantity(item.quantity, scale) : null)}
										<li class="flex min-h-11 items-start gap-3 py-2 text-[18px] leading-snug">
											<button
												type="button"
												role="checkbox"
												aria-checked={checked}
												aria-label={`Mark ${item.plainText}`}
												onclick={() => toggleIng(item.id)}
												class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border text-xs {checked
													? 'border-stone-500 bg-stone-500 text-white'
													: 'border-stone-300 bg-white'}"
											>
												{#if checked}✓{/if}
											</button>
											<span class="recipe-inline flex-1 {checked ? 'text-stone-400 line-through' : 'text-stone-900'}">
												{#if scaledQty !== null}
													<span class={scale !== 1 && !checked ? 'rounded bg-yellow-100 px-1 font-mono font-semibold' : ''}>
														{scaledQty}
													</span>
												{/if}
												<!-- eslint-disable-next-line svelte/no-at-html-tags -->
												{@html item.htmlRest}
											</span>
										</li>
									{/each}
								</ul>
							</div>
						{/each}
					</div>
				</section>

				<!-- Cards 1..N: Individual steps -->
				{#each parsed.steps as step (step.id)}
					{const done = $derived(checkedSteps.has(step.id))}
					<section class="flex w-full shrink-0 snap-start flex-col overflow-y-auto px-5 py-8 sm:px-8">
						<div class="mx-auto my-auto w-full max-w-xl space-y-5">
							<div class="flex items-center justify-between font-mono text-xs text-stone-400">
								<span class="uppercase tracking-wider">{step.sectionTitle}</span>
								<span>Step {step.index} of {parsed.steps.length}</span>
							</div>

							<div
								class="recipe-inline text-[22px] leading-[1.55] font-normal sm:text-[26px] {done
									? 'text-stone-400 line-through'
									: 'text-stone-950'}"
							>
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								{@html step.html}
							</div>

							<div class="pt-2">
								<button
									type="button"
									onclick={() => toggleStep(step.id)}
									class="inline-flex min-h-11 items-center gap-2 rounded-md border px-3.5 py-2 font-mono text-xs transition-colors {done
										? 'border-stone-400 bg-stone-100 text-stone-600'
										: 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'}"
								>
									<span>{done ? '✓ Marked done' : 'Mark step done'}</span>
								</button>
							</div>
						</div>
					</section>
				{/each}
			</div>
		{/if}

		<!-- Bottom thumb navigation bar (safe-area friendly) -->
		<div
			class="flex shrink-0 items-center justify-between gap-3 border-t border-stone-200 bg-stone-50/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
		>
			<button
				type="button"
				onclick={() => {
					peekIngredients = false;
					goToCard(activeCard - 1);
				}}
				disabled={activeCard === 0}
				class="min-h-12 min-w-[5.5rem] rounded-md border border-stone-300 bg-white px-4 font-mono text-sm font-medium text-stone-800 hover:border-stone-500 disabled:opacity-35"
			>
				← Back
			</button>

			<div class="text-center font-mono text-xs text-stone-500">
				{#if activeCard === 0}
					Ingredients
				{:else}
					{activeCard} / {parsed.steps.length}
				{/if}
			</div>

			<button
				type="button"
				onclick={() => {
					peekIngredients = false;
					goToCard(activeCard + 1);
				}}
				disabled={activeCard >= totalCards - 1}
				class="min-h-12 min-w-[5.5rem] rounded-md bg-stone-900 px-4 font-mono text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-35"
			>
				Next →
			</button>
		</div>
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
		margin-top: 0.35rem;
		padding-left: 1.25rem;
		list-style-type: disc;
		font-size: 0.94em;
		color: #57534e;
	}
	.recipe-inline :global(li) {
		margin-top: 0.15rem;
	}
</style>
