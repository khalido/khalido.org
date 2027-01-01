<script lang="ts">
	import type { Attachment } from 'svelte/attachments';

	let {
		url,
		author = '',
		handle = '',
		date = '',
		content = '',
		quoteAuthor = '',
		quoteHandle = '',
		quoteUrl = '',
		quoteText = '',
		mode
	}: {
		url: string;
		author?: string;
		handle?: string;
		date?: string;
		content?: string;
		quoteAuthor?: string;
		quoteHandle?: string;
		quoteUrl?: string;
		quoteText?: string;
		mode?: 'static' | 'native';
	} = $props();

	const cleanUrl = $derived.by(() => {
		try {
			const u = new URL(url.trim());
			// Strip tracking params (?s=20, etc.) and normalize twitter.com -> x.com
			return `https://x.com${u.pathname}`;
		} catch {
			return url;
		}
	});

	const tweetId = $derived(cleanUrl.match(/\/status\/(\d+)/)?.[1] ?? '');
	const inferredHandle = $derived(
		handle || cleanUrl.match(/x\.com\/([^/]+)\/status\//)?.[1] || ''
	);
	const resolvedMode = $derived<'static' | 'native'>(
		mode ?? (content.trim().length > 0 ? 'static' : 'native')
	);

	let nativeState = $state<'loading' | 'ready' | 'fallback'>('loading');

	function loadTwitterWidgets(): Promise<{
		widgets?: {
			createTweet: (
				id: string,
				el: HTMLElement,
				opts?: Record<string, unknown>
			) => Promise<HTMLElement | undefined>;
		};
	} | null> {
		const w = window as unknown as {
			twttr?: {
				widgets?: {
					createTweet: (
						id: string,
						el: HTMLElement,
						opts?: Record<string, unknown>
					) => Promise<HTMLElement | undefined>;
				};
				ready?: (cb: () => void) => void;
			};
			__khalidoTwttrPromise?: Promise<unknown>;
		};

		if (w.twttr?.widgets?.createTweet) return Promise.resolve(w.twttr);
		if (!w.__khalidoTwttrPromise) {
			w.__khalidoTwttrPromise = new Promise((resolve) => {
				const script = document.createElement('script');
				script.src = 'https://platform.twitter.com/widgets.js';
				script.async = true;
				script.charset = 'utf-8';
				script.onload = () => {
					if (w.twttr?.ready) w.twttr.ready(() => resolve(w.twttr ?? null));
					else resolve(w.twttr ?? null);
				};
				script.onerror = () => resolve(null);
				document.head.appendChild(script);
			});
		}
		return w.__khalidoTwttrPromise as Promise<{
			widgets?: {
				createTweet: (
					id: string,
					el: HTMLElement,
					opts?: Record<string, unknown>
				) => Promise<HTMLElement | undefined>;
			};
		} | null>;
	}

	const mountNativeTweet: Attachment<HTMLElement> = (node) => {
		const id = tweetId;
		if (!id) {
			nativeState = 'fallback';
			return;
		}
		let cancelled = false;
		nativeState = 'loading';
		node.replaceChildren();

		// Timeout fallback if adblocker / strict tracking protection blocks platform.twitter.com
		const timer = window.setTimeout(() => {
			if (!cancelled && nativeState === 'loading') nativeState = 'fallback';
		}, 5000);

		void loadTwitterWidgets().then(async (twttr) => {
			if (cancelled) return;
			if (!twttr?.widgets?.createTweet) {
				nativeState = 'fallback';
				return;
			}
			try {
				const el = await twttr.widgets.createTweet(id, node, {
					theme: 'light',
					dnt: true,
					conversation: 'none',
					width: 520,
					align: 'left'
				});
				if (!cancelled) {
					nativeState = el ? 'ready' : 'fallback';
				}
			} catch {
				if (!cancelled) nativeState = 'fallback';
			}
		});

		return () => {
			cancelled = true;
			window.clearTimeout(timer);
		};
	};

	const paragraphs = $derived(
		content
			.trim()
			.split(/\n{2,}/)
			.map((p) => p.trim())
			.filter(Boolean)
	);
</script>

{#if resolvedMode === 'static'}
	<figure class="not-prose my-4 max-w-[540px] rounded-lg border border-stone-200 bg-stone-50/60 px-4 py-3.5 text-[15px] leading-[1.58] text-stone-900">
		<div class="mb-2 flex items-baseline justify-between gap-2 font-mono text-xs text-stone-500">
			<div class="flex flex-wrap items-baseline gap-x-1.5">
				{#if author}
					<span class="font-sans text-[13.5px] font-semibold text-stone-900">{author}</span>
				{/if}
				{#if inferredHandle}
					<!-- eslint-disable svelte/no-navigation-without-resolve -->
					<a
						href={cleanUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="text-stone-500 hover:text-blue-700 hover:underline"
					>
						@{inferredHandle}
					</a>
					<!-- eslint-enable -->
				{/if}
				{#if date}
					<span class="text-stone-300">·</span>
					<time datetime={date}>{date}</time>
				{/if}
			</div>
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href={cleanUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="shrink-0 text-[11px] text-stone-400 hover:text-blue-700 hover:underline"
			>
				x.com ↗
			</a>
			<!-- eslint-enable -->
		</div>

		<div class="space-y-2 whitespace-pre-line text-stone-800">
			{#each paragraphs as para, i (i)}
				<p>{para}</p>
			{/each}
		</div>

		{#if quoteText}
			<div class="mt-3 rounded-md border border-stone-200/90 bg-white px-3.5 py-2.5 text-[13.5px] leading-relaxed text-stone-700">
				{#if quoteHandle || quoteAuthor}
					<div class="mb-1 flex items-baseline gap-1.5 font-mono text-[11.5px] text-stone-500">
						{#if quoteAuthor}
							<span class="font-sans font-semibold text-stone-800">{quoteAuthor}</span>
						{/if}
						{#if quoteHandle}
							<!-- eslint-disable svelte/no-navigation-without-resolve -->
							{#if quoteUrl}
								<a
									href={quoteUrl}
									target="_blank"
									rel="noopener noreferrer"
									class="hover:text-blue-700 hover:underline"
								>
									@{quoteHandle}
								</a>
							{:else}
								<span>@{quoteHandle}</span>
							{/if}
							<!-- eslint-enable -->
						{/if}
					</div>
				{/if}
				<p class="whitespace-pre-line">{quoteText}</p>
			</div>
		{/if}
	</figure>
{:else}
	<div class="not-prose my-4 max-w-[520px]">
		<div {@attach mountNativeTweet}></div>

		{#if nativeState !== 'ready'}
			<div class="rounded-lg border border-stone-200 bg-stone-50/70 px-4 py-3 font-mono text-xs text-stone-500">
				{#if nativeState === 'loading'}
					<span>Loading post from @{inferredHandle || 'x.com'}…</span>
				{:else}
					<span>X embed blocked or unavailable —</span>
				{/if}
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a
					href={cleanUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="ml-1 text-blue-700 underline decoration-blue-700/35 underline-offset-2 hover:text-blue-800"
				>
					View on X ↗
				</a>
				<!-- eslint-enable -->
			</div>
		{/if}
	</div>
{/if}
