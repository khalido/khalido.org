<script lang="ts">
	import { AreaChart, Html, Tooltip, defaultChartPadding } from 'layerchart';
	import rawData from './data.json';

	const { history, demographiaBenchmarks } = rawData;

	let track = $state<'aus' | 'sydney'>('aus');
	let activeRefs = $state<string[]>(['usa', 'gbr', 'nzl']);

	const refOptions = demographiaBenchmarks.filter((b) =>
		['usa', 'gbr', 'can', 'nzl', 'lon'].includes(b.id)
	);

	function parseUtcDate(s: string): Date {
		const [y, m, d] = s.split('-').map(Number);
		return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
	}

	const points = $derived(
		history.australia.map((p) => ({
			date: parseUtcDate(p.date),
			period: p.period,
			oecdIndex: p.oecdIndex,
			multiple: track === 'aus' ? p.ausMultiple : p.sydneyMultiple
		}))
	);

	const peakPt = $derived(points.reduce((m, p) => (p.multiple > m.multiple ? p : m), points[0]));
	const latestPt = $derived(points[points.length - 1]);

	const equivalentPast = $derived.by(() => {
		const peakIdx = points.findIndex((p) => p.period === peakPt.period);
		for (let i = peakIdx - 1; i >= 0; i--) {
			if (points[i].multiple <= latestPt.multiple) return points[i];
		}
		return null;
	});

	const yMax = $derived(track === 'sydney' ? 16 : 12);

	const visibleRefs = $derived(refOptions.filter((r) => activeRefs.includes(r.id)));

	function toggleRef(id: string) {
		activeRefs = activeRefs.includes(id)
			? activeRefs.filter((x) => x !== id)
			: [...activeRefs, id];
	}
</script>

<div class="not-prose my-6 rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
	<div class="flex flex-wrap items-baseline justify-between gap-2">
		<div>
			<div class="text-base font-semibold text-stone-900">
				Looking backwards: {track === 'aus' ? 'Australia' : 'Sydney (implied)'} price-to-income multiple (1980–2026)
			</div>
			<p class="mt-0.5 text-xs text-stone-500">
				Quarterly OECD Price-to-Income index anchored to Demographia 2026 (Q3 2025: Australia 9.9×, Sydney 14.0×).
			</p>
		</div>

		<div class="flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 p-0.5 text-xs">
			<button
				type="button"
				onclick={() => (track = 'aus')}
				class="rounded px-2.5 py-1 transition-colors {track === 'aus'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Australia
			</button>
			<button
				type="button"
				onclick={() => (track = 'sydney')}
				class="rounded px-2.5 py-1 transition-colors {track === 'sydney'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Sydney
			</button>
		</div>
	</div>

	<!-- Toggleable rich-country horizontal reference lines -->
	<div class="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
		<span class="text-stone-400">Compare lines:</span>
		{#each refOptions as r (r.id)}
			{@const on = activeRefs.includes(r.id)}
			<button
				type="button"
				onclick={() => toggleRef(r.id)}
				class="rounded-full border px-2 py-0.5 transition-colors {on
					? 'border-amber-400 bg-amber-50 font-medium text-amber-800'
					: 'border-stone-200 bg-white text-stone-500 hover:border-stone-300'}"
			>
				{r.label} ({r.multiple}×)
			</button>
		{/each}
	</div>

	<!-- Summary callout -->
	<div class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-stone-600">
		<span>
			Peak: <strong class="font-mono text-rose-700">{peakPt.multiple.toFixed(1)}×</strong> ({peakPt.period})
		</span>
		<span>
			Latest: <strong class="font-mono text-blue-800">{latestPt.multiple.toFixed(1)}×</strong> ({latestPt.period})
		</span>
		{#if equivalentPast}
			<span>
				Matches pre-peak level from: <strong class="font-mono text-stone-900">{equivalentPast.period}</strong>
			</span>
		{/if}
	</div>

	<div class="relative mt-3 h-[330px] w-full min-w-0 overflow-x-clip">
		<AreaChart
			data={points}
			x="date"
			y="multiple"
			series={[
				{
					key: 'multiple',
					label: track === 'aus' ? 'Australia' : 'Sydney',
					value: 'multiple',
					color: '#1e40af'
				}
			]}
			seriesLayout="overlap"
			yDomain={[0, yMax]}
			padding={defaultChartPadding({ left: 42, right: 18, top: 24, bottom: 26 })}
			props={{
				area: { fillOpacity: 0.1, line: { strokeWidth: 1.75 } },
				grid: { y: true, x: false, class: 'stroke-stone-200/80' },
				xAxis: { format: (d: Date) => String(d.getUTCFullYear()), tickLength: 4 },
				yAxis: { format: (v: number) => `${v}×`, ticks: 6 }
			}}
		>
			{#snippet aboveContext({ context })}
				<Html pointerEvents={false} zIndex={10}>
					<!-- Horizontal rich-country peer reference lines -->
					{#each visibleRefs as ref (ref.id)}
						{@const ry = Number(context.yScale(ref.multiple))}
						{#if Number.isFinite(ry) && ry >= 0 && ry <= context.height}
							<div
								class="absolute left-0 right-0 border-t border-dashed border-amber-500/75"
								style:top="{ry}px"
							>
								<span
									class="absolute -top-2.5 left-1.5 rounded bg-white/90 px-1 text-[10px] font-medium text-amber-800"
								>
									{ref.label} {ref.multiple}×
								</span>
							</div>
						{/if}
					{/each}

					<!-- Horizontal lookback line from "now" (2026-Q3) -->
					{@const nowY = Number(context.yScale(latestPt.multiple))}
					{@const nowX = Number(context.xScale(latestPt.date))}
					{@const peakX = Number(context.xScale(peakPt.date))}
					{@const peakY = Number(context.yScale(peakPt.multiple))}
					{#if Number.isFinite(nowY)}
						<div
							class="absolute left-0 right-0 border-t border-dotted border-blue-600/70"
							style:top="{nowY}px"
						></div>
						<!-- Current marker dot -->
						<div
							class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-700 ring-2 ring-white"
							style:left="{nowX}px"
							style:top="{nowY}px"
						></div>
						<!-- Peak marker dot + badge -->
						<div
							class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-600 ring-2 ring-white"
							style:left="{peakX}px"
							style:top="{peakY}px"
						></div>
						<div
							class="absolute -translate-x-full -translate-y-full whitespace-nowrap rounded-full border border-rose-200 bg-white/95 px-2 py-0.5 text-[10px] font-medium text-rose-700 shadow-2xs"
							style:left="{Math.max(120, peakX - 6)}px"
							style:top="{Math.max(20, peakY - 6)}px"
						>
							Peak {peakPt.multiple.toFixed(1)}× ({peakPt.period})
						</div>
					{/if}
				</Html>
			{/snippet}

			{#snippet tooltip()}
				<Tooltip.Root variant="none">
					{#snippet children({ data })}
						{#if data}
							<div class="rounded-md border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
								<div class="font-medium text-stone-800">{data.period}</div>
								<div class="mt-0.5 font-mono font-semibold text-blue-800">
									{Number(data.multiple).toFixed(2)}× income
								</div>
								<div class="font-mono text-[11px] text-stone-400">
									OECD index: {data.oecdIndex} (2015=100)
								</div>
							</div>
						{/if}
					{/snippet}
				</Tooltip.Root>
			{/snippet}
		</AreaChart>
	</div>
</div>
