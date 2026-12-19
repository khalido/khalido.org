<script lang="ts">
	let {
		id,
		title = 'YouTube video',
		start = 0
	}: {
		id: string;
		title?: string;
		start?: number;
	} = $props();

	let playing = $state(false);

	const embedSrc = $derived.by(() => {
		const params = new URLSearchParams({ autoplay: '1', rel: '0' });
		if (start > 0) params.set('start', String(start));
		return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params.toString()}`;
	});

	const watchUrl = $derived(
		start > 0
			? `https://youtu.be/${encodeURIComponent(id)}?t=${start}`
			: `https://youtu.be/${encodeURIComponent(id)}`
	);

	const posterUrl = $derived(`https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`);
</script>

<figure class="not-prose my-5 max-w-2xl">
	<div class="relative aspect-video w-full overflow-hidden rounded-lg border border-stone-200 bg-stone-950">
		{#if playing}
			<iframe
				src={embedSrc}
				{title}
				class="h-full w-full border-0"
				allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
				referrerpolicy="strict-origin-when-cross-origin"
				allowfullscreen
			></iframe>
		{:else}
			<button
				type="button"
				onclick={() => (playing = true)}
				aria-label={`Play ${title}`}
				class="group relative block h-full w-full cursor-pointer text-left"
			>
				<img
					src={posterUrl}
					alt={title}
					loading="lazy"
					decoding="async"
					class="h-full w-full object-cover opacity-90 transition-opacity duration-150 group-hover:opacity-100"
				/>
				<span
					class="absolute inset-0 flex items-center justify-center bg-black/15 transition-colors group-hover:bg-black/5"
				>
					<span
						class="flex h-14 w-14 items-center justify-center rounded-full bg-stone-950/85 text-white shadow-lg transition-transform duration-150 group-hover:scale-105 group-hover:bg-red-600"
					>
						<svg class="ml-0.5 h-6 w-6 fill-current" viewBox="0 0 24 24" aria-hidden="true">
							<path d="M8 5v14l11-7z" />
						</svg>
					</span>
				</span>
			</button>
		{/if}
	</div>
	<figcaption class="mt-1.5 flex items-center justify-between gap-2 text-xs text-stone-500">
		<span class="truncate">{title !== 'YouTube video' ? title : ''}</span>
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<a
			href={watchUrl}
			target="_blank"
			rel="noopener noreferrer"
			class="shrink-0 font-mono text-[11px] text-stone-400 hover:text-stone-700"
		>
			youtube ↗
		</a>
		<!-- eslint-enable -->
	</figcaption>
</figure>
