<script lang="ts">
	import { AreaChart, Html, LineChart, Tooltip, defaultChartPadding } from 'layerchart';
	import rawData from './data.json';

	const { history, demographiaBenchmarks } = rawData;

	type ViewMode = 'aus' | 'sydney' | 'oecd';

	let mode = $state<ViewMode>('aus');
	let activeRefs = $state<string[]>(['usa', 'gbr', 'nzl']);
	let activePeers = $state<string[]>(['AUS', 'USA', 'GBR', 'CAN', 'NZL']);
	let showData = $state(false);

	const PEER_META = [
		{ code: 'AUS', label: 'Australia', color: '#e3120b' },
		{ code: 'USA', label: 'United States', color: '#076fa1' },
		{ code: 'GBR', label: 'United Kingdom', color: '#d97706' },
		{ code: 'CAN', label: 'Canada', color: '#0d9488' },
		{ code: 'NZL', label: 'New Zealand', color: '#7c3aed' },
		{ code: 'JPN', label: 'Japan', color: '#0891b2' },
		{ code: 'DEU', label: 'Germany', color: '#78716c' }
	] as const;

	type PeerCode = (typeof PEER_META)[number]['code'];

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
			multiple: mode === 'sydney' ? p.sydneyMultiple : p.ausMultiple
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

	const yMax = $derived(mode === 'sydney' ? 16 : 12);
	const visibleRefs = $derived(refOptions.filter((r) => activeRefs.includes(r.id)));

	// Wide quarterly table for multi-country OECD Price-to-Income Index (2015 = 100)
	interface OecdRow {
		period: string;
		date: Date;
		AUS?: number;
		USA?: number;
		GBR?: number;
		CAN?: number;
		NZL?: number;
		JPN?: number;
		DEU?: number;
	}

	const oecdRows = $derived.by<OecdRow[]>(() => {
		const byPeriod: Record<string, OecdRow> = {};
		const peers = history.oecdPeerIndices as Record<
			PeerCode,
			Array<{ period: string; date: string; index: number }>
		>;
		for (const meta of PEER_META) {
			for (const pt of peers[meta.code] ?? []) {
				const row = (byPeriod[pt.period] ??= {
					period: pt.period,
					date: parseUtcDate(pt.date)
				});
				row[meta.code] = pt.index;
			}
		}
		return Object.values(byPeriod).sort((a, b) => a.period.localeCompare(b.period));
	});

	const activePeerMeta = $derived(PEER_META.filter((p) => activePeers.includes(p.code)));

	const oecdSeries = $derived(
		activePeerMeta.map((p) => ({
			key: p.code,
			label: p.label,
			value: p.code,
			color: p.color
		}))
	);

	const oecdYMax = $derived.by(() => {
		let maxVal = 130;
		for (const row of oecdRows) {
			for (const p of activePeerMeta) {
				const v = row[p.code];
				if (typeof v === 'number' && v > maxVal) maxVal = v;
			}
		}
		return Math.ceil((maxVal + 8) / 20) * 20;
	});

	function toggleRef(id: string) {
		activeRefs = activeRefs.includes(id)
			? activeRefs.filter((x) => x !== id)
			: [...activeRefs, id];
	}

	function togglePeer(code: string) {
		if (activePeers.includes(code)) {
			if (activePeers.length === 1) return; // keep at least one line visible
			activePeers = activePeers.filter((c) => c !== code);
		} else {
			activePeers = [...activePeers, code];
		}
	}

	function downloadCsv() {
		let csv = '';
		let name = '';
		if (mode === 'oecd') {
			const cols = activePeerMeta.map((p) => p.code);
			csv = ['period,' + cols.join(',')].concat(
				oecdRows.map((r) => [r.period, ...cols.map((c) => r[c] ?? '')].join(','))
			).join('\n');
			name = 'oecd-housing-price-to-income-index.csv';
		} else {
			csv = ['period,oecd_index_2015_100,aus_implied_multiple,sydney_implied_multiple']
				.concat(
					history.australia.map(
						(p) => `${p.period},${p.oecdIndex},${p.ausMultiple},${p.sydneyMultiple}`
					)
				)
				.join('\n');
			name = `australia-housing-multiple-${mode}.csv`;
		}
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = name;
		a.click();
		URL.revokeObjectURL(url);
	}
</script>

<figure class="not-prose my-8 border-t border-stone-300 bg-white pt-0 pb-4">
	<!-- Economist-style crimson editorial tab -->
	<div class="mb-3 h-1.5 w-9 bg-[#e3120b]"></div>

	<div class="flex flex-wrap items-start justify-between gap-2">
		<div class="max-w-xl">
			<div class="text-[17px] font-bold leading-snug tracking-tight text-stone-950">
				{#if mode === 'oecd'}
					Australia kept climbing years after peer housing bubbles turned down
				{:else if mode === 'sydney'}
					Sydney peaked above 14× income — inside 1990 bubble Tokyo territory
				{:else}
					Even after 2026's pullback, Australia sits at double the US multiple
				{/if}
			</div>
			<p class="mt-0.5 text-xs text-stone-500">
				{#if mode === 'oecd'}
					OECD Analytical House Prices price-to-income index (2015 = 100) · 1990–2026-Q3
				{:else}
					Implied {mode === 'aus' ? 'Australia' : 'Sydney'} price-to-income multiple (OECD HPI_YDH scaled to Demographia 2026 Q3-2025) · 1980–2026-Q3
				{/if}
			</p>
		</div>

		<!-- Dataset / view switcher -->
		<div class="flex items-center gap-0.5 rounded border border-stone-200 bg-stone-50 p-0.5 text-xs">
			<button
				type="button"
				onclick={() => (mode = 'aus')}
				class="rounded px-2.5 py-1 transition-colors {mode === 'aus'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Australia (×)
			</button>
			<button
				type="button"
				onclick={() => (mode = 'sydney')}
				class="rounded px-2.5 py-1 transition-colors {mode === 'sydney'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Sydney (×)
			</button>
			<button
				type="button"
				onclick={() => (mode = 'oecd')}
				class="rounded px-2.5 py-1 transition-colors {mode === 'oecd'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				OECD Index
			</button>
		</div>
	</div>

	{#if mode === 'oecd'}
		<!-- Multi-country toggles -->
		<div class="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
			<span class="text-stone-400">Countries:</span>
			{#each PEER_META as peer (peer.code)}
				{@const on = activePeers.includes(peer.code)}
				<button
					type="button"
					onclick={() => togglePeer(peer.code)}
					class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 transition-colors {on
						? 'border-stone-300 bg-stone-100 font-medium text-stone-900'
						: 'border-stone-200 bg-white text-stone-400 hover:border-stone-300 hover:text-stone-600'}"
				>
					<span
						class="h-2 w-2 rounded-full"
						style:background-color={on ? peer.color : '#d6d3d1'}
					></span>
					{peer.label}
				</button>
			{/each}
		</div>

		<div class="relative mt-3 h-[330px] w-full min-w-0 overflow-x-clip">
			<LineChart
				data={oecdRows}
				x="date"
				series={oecdSeries}
				yDomain={[40, oecdYMax]}
				padding={defaultChartPadding({ left: 44, right: 18, top: 16, bottom: 26 })}
				props={{
					spline: { strokeWidth: 1.75 },
					grid: { y: true, x: false, class: 'stroke-stone-200/80' },
					xAxis: { format: (d: Date) => String(d.getUTCFullYear()), tickLength: 4 },
					yAxis: { format: (v: number) => String(v), ticks: 6 }
				}}
			>
				{#snippet aboveContext({ context })}
					<Html pointerEvents={false} zIndex={10}>
						{@const baseY = Number(context.yScale(100))}
						{#if Number.isFinite(baseY)}
							<div
								class="absolute left-0 right-0 border-t border-dashed border-stone-400/80"
								style:top="{baseY}px"
							>
								<span
									class="absolute -top-2.5 right-1 rounded bg-white/90 px-1 text-[10px] font-medium text-stone-500"
								>
									2015 baseline = 100
								</span>
							</div>
						{/if}
					</Html>
				{/snippet}

				{#snippet tooltip({ context })}
					<Tooltip.Root variant="none">
						{#snippet children({ data })}
							{#if data}
								<div class="rounded-md border border-stone-200 bg-white/95 px-2.5 py-2 text-xs shadow-md">
									<div class="mb-1 font-medium text-stone-800">{data.period}</div>
									<div class="space-y-0.5">
										{#each context.series.visibleSeries as s (s.key)}
											{@const val = data[s.key]}
											{#if typeof val === 'number'}
												<div class="flex items-center justify-between gap-4">
													<span class="inline-flex items-center gap-1.5 text-stone-600">
														<span
															class="inline-block h-2 w-2 rounded-full"
															style:background-color={s.color}
														></span>
														{s.label}
													</span>
													<span class="font-mono font-semibold text-stone-900">
														{val.toFixed(1)}
													</span>
												</div>
											{/if}
										{/each}
									</div>
								</div>
							{/if}
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</LineChart>
		</div>
	{:else}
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
						label: mode === 'aus' ? 'Australia' : 'Sydney',
						value: 'multiple',
						color: '#076fa1'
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

						{@const nowY = Number(context.yScale(latestPt.multiple))}
						{@const nowX = Number(context.xScale(latestPt.date))}
						{@const peakX = Number(context.xScale(peakPt.date))}
						{@const peakY = Number(context.yScale(peakPt.multiple))}
						{#if Number.isFinite(nowY)}
							<div
								class="absolute left-0 right-0 border-t border-dotted border-blue-600/70"
								style:top="{nowY}px"
							></div>
							<div
								class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-700 ring-2 ring-white"
								style:left="{nowX}px"
								style:top="{nowY}px"
							></div>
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
	{/if}

	<!-- Inspect underlying data / CSV download bar -->
	<figcaption class="mt-3 border-t border-stone-200 pt-2 text-[11px] text-stone-500">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span>
				Source: OECD Analytical House Prices (<code class="font-mono">HPI_YDH</code>){mode === 'oecd' ? '' : '; Demographia 2026 anchor'}.
			</span>
			<div class="flex items-center gap-2">
				<button
					type="button"
					onclick={downloadCsv}
					class="rounded border border-stone-200 px-2 py-0.5 text-stone-600 hover:bg-stone-50 hover:text-stone-900"
				>
					Download CSV
				</button>
				<button
					type="button"
					onclick={() => (showData = !showData)}
					aria-expanded={showData}
					class="rounded border border-stone-200 px-2 py-0.5 font-medium text-stone-700 hover:bg-stone-50"
				>
					{showData ? 'Hide data' : 'Inspect data'}
				</button>
			</div>
		</div>

		{#if showData}
			<div class="mt-3 rounded-lg border border-stone-200 bg-stone-50/50">
				{#if mode !== 'oecd'}
					<div class="border-b border-stone-200 px-3 py-1.5 text-[11px] text-stone-500">
						Formula: <code class="font-mono text-stone-700">implied_multiple = (oecd_index / 121.57) × {mode === 'sydney' ? '14.0' : '9.9'}</code> (anchored at 2025-Q3). Showing newest first ({history.australia.length} quarters).
					</div>
				{/if}
				<div class="max-h-56 overflow-auto">
					{#if mode === 'oecd'}
						<table class="w-full border-collapse text-left font-mono text-[11px]">
							<thead class="sticky top-0 bg-stone-100 text-stone-600">
								<tr>
									<th class="px-2.5 py-1.5 font-semibold">Quarter</th>
									{#each activePeerMeta as p (p.code)}
										<th class="px-2.5 py-1.5 text-right font-semibold">{p.code}</th>
									{/each}
								</tr>
							</thead>
							<tbody class="divide-y divide-stone-100 bg-white text-stone-700">
								{#each [...oecdRows].reverse().slice(0, 60) as row (row.period)}
									<tr>
										<td class="px-2.5 py-1">{row.period}</td>
										{#each activePeerMeta as p (p.code)}
											<td class="px-2.5 py-1 text-right">
												{typeof row[p.code] === 'number' ? row[p.code]?.toFixed(1) : '—'}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					{:else}
						<table class="w-full border-collapse text-left font-mono text-[11px]">
							<thead class="sticky top-0 bg-stone-100 text-stone-600">
								<tr>
									<th class="px-2.5 py-1.5 font-semibold">Quarter</th>
									<th class="px-2.5 py-1.5 text-right font-semibold">OECD (2015=100)</th>
									<th class="px-2.5 py-1.5 text-right font-semibold">Aus (×)</th>
									<th class="px-2.5 py-1.5 text-right font-semibold">Sydney (×)</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-stone-100 bg-white text-stone-700">
								{#each [...history.australia].reverse().slice(0, 60) as pt (pt.period)}
									<tr>
										<td class="px-2.5 py-1">{pt.period}</td>
										<td class="px-2.5 py-1 text-right">{pt.oecdIndex.toFixed(1)}</td>
										<td class="px-2.5 py-1 text-right font-medium text-[#076fa1]">{pt.ausMultiple.toFixed(2)}×</td>
										<td class="px-2.5 py-1 text-right">{pt.sydneyMultiple.toFixed(2)}×</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>
			</div>
		{/if}
	</figcaption>
</figure>
