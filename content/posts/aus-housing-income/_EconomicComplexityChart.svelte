<script lang="ts">
	import { BarChart, Html, LineChart, Tooltip, defaultChartPadding } from 'layerchart';
	import rawData from './data.json';

	const { economicComplexity, smallBusiness } = rawData;

	type ViewMode = 'peers' | 'slide' | 'sme';
	let mode = $state<ViewMode>('peers');
	let showData = $state(false);

	const peerBarRows = $derived(
		economicComplexity.peers
			.filter((p) => p.code !== 'PAK') // keep chart clean: focus on rich/resource peers + immediate neighbours
			.map((p) => ({
				...p,
				label: `${p.name} (#${p.rank2024})`
			}))
	);

	// 30-year ECI score trajectory comparing Australia against resource-rich & industrial peers
	const TRACK_CODES = [
		{ code: 'DEU', label: 'Germany', color: '#94a3b8' },
		{ code: 'CAN', label: 'Canada', color: '#076fa1' },
		{ code: 'NOR', label: 'Norway', color: '#0d9488' },
		{ code: 'NZL', label: 'New Zealand', color: '#d97706' },
		{ code: 'AUS', label: 'Australia', color: '#e3120b' }
	] as const;

	interface EciYearRow {
		year: number;
		date: Date;
		DEU?: number;
		CAN?: number;
		NOR?: number;
		NZL?: number;
		AUS?: number;
	}

	const slideRows = $derived.by<EciYearRow[]>(() => {
		const byYear: Record<number, EciYearRow> = {};
		for (const meta of TRACK_CODES) {
			const peer = economicComplexity.peers.find((p) => p.code === meta.code);
			if (!peer) continue;
			for (const pt of peer.series) {
				const row = (byYear[pt.year] ??= {
					year: pt.year,
					date: new Date(Date.UTC(pt.year, 0, 1))
				});
				row[meta.code] = pt.eci;
			}
		}
		return Object.values(byYear).sort((a, b) => a.year - b.year);
	});

	const slideSeries = TRACK_CODES.map((c) => ({
		key: c.code,
		label: c.label,
		value: c.code,
		color: c.color
	}));

	const ausPeer = $derived(economicComplexity.peers.find((p) => p.code === 'AUS'));
	const firstSlide = $derived(slideRows[0]);
	const lastSlide = $derived(slideRows[slideRows.length - 1]);

	const cabeeRows = $derived([...smallBusiness.cabeeGrowthFy26]);

	function downloadCsv() {
		const csv = ['iso3,country,group,rank_1995,rank_2024,rank_sitc_2024,eci_2024']
			.concat(
				economicComplexity.peers.map(
					(p) =>
						`${p.code},"${p.name}",${p.group},${p.rank1995 ?? ''},${p.rank2024},${p.rankSitc2024 ?? ''},${p.eci2024}`
				)
			)
			.join('\n');
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'harvard-eci-australia-vs-peers-2024.csv';
		a.click();
		URL.revokeObjectURL(url);
	}
</script>

<figure class="not-prose my-8 border-t border-stone-300 bg-white pt-0 pb-4">
	<!-- Economist-style crimson editorial tab -->
	<div class="mb-3 h-1.5 w-9 bg-[#e3120b]"></div>

	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="max-w-xl">
			<div class="text-[17px] font-bold leading-snug tracking-tight text-stone-950">
				{#if mode === 'sme'}
					98% of Australia's new "businesses" employ nobody
				{:else if mode === 'slide'}
					Australia slid 40 places in economic complexity while housing boomed
				{:else}
					A rich country with the export complexity of Moldova and Uruguay
				{/if}
			</div>
			<p class="mt-0.5 text-xs text-stone-500">
				{#if mode === 'sme'}
					Annual growth in actively trading Australian businesses by size, % · ABS CABEE FY2025–26
				{:else if mode === 'slide'}
					Harvard Economic Complexity Index (HS92 score; higher = more diverse/complex exports) · 1995–{economicComplexity.latestYear}
				{:else}
					Harvard Economic Complexity Index score &amp; global rank (out of {economicComplexity.totalCountries} countries) · {economicComplexity.latestYear}
				{/if}
			</p>
		</div>

		<div class="flex items-center gap-0.5 rounded border border-stone-200 bg-stone-50 p-0.5 text-xs">
			<button
				type="button"
				onclick={() => (mode = 'peers')}
				class="rounded px-2.5 py-1 transition-colors {mode === 'peers'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				ECI peers ({economicComplexity.latestYear})
			</button>
			<button
				type="button"
				onclick={() => (mode = 'slide')}
				class="rounded px-2.5 py-1 transition-colors {mode === 'slide'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				30-yr slide
			</button>
			<button
				type="button"
				onclick={() => (mode = 'sme')}
				class="rounded px-2.5 py-1 transition-colors {mode === 'sme'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Small business
			</button>
		</div>
	</div>

	{#if mode === 'peers'}
		<!-- Color key -->
		<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-600">
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#e3120b]"></span>
				<strong class="text-stone-900">Australia (#{ausPeer?.rank2024 ?? 73})</strong>
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#076fa1]"></span>
				Resource-rich peers (Canada, Norway, NZ, Chile)
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#94a3b8]"></span>
				Industrial rich peers
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#d6d3d1]"></span>
				Immediate ECI neighbours
			</span>
		</div>

		<div class="mt-3 h-[340px] w-full min-w-0">
			<BarChart
				data={peerBarRows}
				orientation="horizontal"
				y="label"
				x="eci2024"
				xDomain={[-0.2, 1.9]}
				xNice={false}
				c="group"
				cDomain={['aus', 'resource-peer', 'rich', 'neighbour']}
				cRange={['#e3120b', '#076fa1', '#94a3b8', '#d6d3d1']}
				seriesLayout="overlap"
				padding={defaultChartPadding({ left: 136, right: 24, top: 6, bottom: 26 })}
				props={{
					bars: { strokeWidth: 0, radius: 2 },
					grid: { x: true, y: false, class: 'stroke-stone-200/80' },
					xAxis: { format: (v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)), ticks: 6 }
				}}
			>
				{#snippet tooltip()}
					<Tooltip.Root variant="none">
						{#snippet children({ data })}
							{#if data}
								<div class="rounded border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
									<div class="font-semibold text-stone-900">{data.name}</div>
									<div class="mt-0.5 font-mono text-[11px] text-stone-700">
										Rank <strong>#{data.rank2024}</strong> / {economicComplexity.totalCountries} (ECI {data.eci2024 > 0 ? '+' : ''}{data.eci2024})
									</div>
									{#if data.rank1995}
										<div class="text-[10px] text-stone-500">
											1995 rank: #{data.rank1995}
											{#if data.rankSitc2024} · SITC rank: #{data.rankSitc2024}{/if}
										</div>
									{/if}
								</div>
							{/if}
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</BarChart>
		</div>
	{:else if mode === 'slide'}
		<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
			{#each TRACK_CODES as c (c.code)}
				<span class="inline-flex items-center gap-1.5 text-stone-700">
					<span class="h-0.5 w-3.5" style:background-color={c.color}></span>
					<span class={c.code === 'AUS' ? 'font-bold text-[#e3120b]' : ''}>{c.label}</span>
				</span>
			{/each}
		</div>

		<div class="relative mt-3 h-[320px] w-full min-w-0 overflow-x-clip">
			<LineChart
				data={slideRows}
				x="date"
				series={slideSeries}
				yDomain={[-0.1, 1.9]}
				padding={defaultChartPadding({ left: 42, right: 24, top: 18, bottom: 26 })}
				props={{
					spline: { strokeWidth: 2 },
					grid: { y: true, x: false, class: 'stroke-stone-200/80' },
					xAxis: { format: (d: Date) => String(d.getUTCFullYear()), tickLength: 4 },
					yAxis: { format: (v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)), ticks: 5 }
				}}
			>
				{#snippet aboveContext({ context })}
					<Html pointerEvents={false} zIndex={10}>
						{#if firstSlide && lastSlide && typeof firstSlide.AUS === 'number' && typeof lastSlide.AUS === 'number'}
							{@const x0 = Number(context.xScale(firstSlide.date))}
							{@const y0 = Number(context.yScale(firstSlide.AUS))}
							{@const x1 = Number(context.xScale(lastSlide.date))}
							{@const y1 = Number(context.yScale(lastSlide.AUS))}
							{#if Number.isFinite(x0) && Number.isFinite(y0)}
								<div
									class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e3120b] ring-2 ring-white"
									style:left="{x0}px"
									style:top="{y0}px"
								></div>
								<div
									class="absolute whitespace-nowrap rounded border border-rose-200 bg-white/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#e3120b]"
									style:left="{x0 + 6}px"
									style:top="{y0 + 6}px"
								>
									1995: Aus #33 (+0.77)
								</div>
							{/if}
							{#if Number.isFinite(x1) && Number.isFinite(y1)}
								<div
									class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e3120b] ring-2 ring-white"
									style:left="{x1}px"
									style:top="{y1}px"
								></div>
								<div
									class="absolute -translate-x-full -translate-y-full whitespace-nowrap rounded border border-rose-200 bg-white/95 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#e3120b]"
									style:left="{x1 - 4}px"
									style:top="{y1 - 8}px"
								>
									2024: Aus #73 (+0.13)
								</div>
							{/if}
						{/if}
					</Html>
				{/snippet}

				{#snippet tooltip({ context })}
					<Tooltip.Root variant="none">
						{#snippet children({ data })}
							{#if data}
								<div class="rounded border border-stone-200 bg-white/95 px-2.5 py-2 text-xs shadow-md">
									<div class="mb-1 font-medium text-stone-800">{data.year}</div>
									<div class="space-y-0.5 font-mono text-[11px]">
										{#each context.series.visibleSeries as s (s.key)}
											{@const val = data[s.key]}
											{#if typeof val === 'number'}
												<div class="flex items-center justify-between gap-4">
													<span class="inline-flex items-center gap-1.5 font-sans text-stone-600">
														<span
															class="inline-block h-2 w-2 rounded-full"
															style:background-color={s.color}
														></span>
														{s.label}
													</span>
													<strong class="text-stone-900">
														{val > 0 ? '+' : ''}{val.toFixed(2)}
													</strong>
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
		<div class="mt-4 h-[185px] w-full min-w-0">
			<BarChart
				data={cabeeRows}
				orientation="horizontal"
				y="label"
				x="growthPct"
				xDomain={[0, 5.5]}
				xNice={false}
				c="id"
				cDomain={['non-employing', 'micro-1-4', 'small-5-19']}
				cRange={['#94a3b8', '#e3120b', '#e3120b']}
				seriesLayout="overlap"
				padding={defaultChartPadding({ left: 195, right: 28, top: 8, bottom: 26 })}
				props={{
					bars: { strokeWidth: 0, radius: 2 },
					grid: { x: true, y: false, class: 'stroke-stone-200/80' },
					xAxis: { format: (v: number) => `+${v}%`, ticks: 6 }
				}}
			>
				{#snippet tooltip()}
					<Tooltip.Root variant="none">
						{#snippet children({ data })}
							{#if data}
								<div class="rounded border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
									<div class="font-semibold text-stone-900">{data.label}</div>
									<div class="mt-0.5 font-mono text-[11px] text-stone-700">
										+{data.growthPct}% ({data.netChange.toLocaleString('en-US')} net new · {data.total.toLocaleString('en-US')} total)
									</div>
									<div class="text-[10px] text-stone-500">
										{data.shareOfGrowthPct}% of all net business growth in FY2025–26
									</div>
								</div>
							{/if}
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</BarChart>
		</div>

		<!-- Structural shrinkage callout strip -->
		<div class="mt-3 grid gap-2 border-t border-stone-100 pt-3 sm:grid-cols-3">
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-[#e3120b]">
					{smallBusiness.gdpShare.y2006}% → {smallBusiness.gdpShare.y2025}%
				</div>
				<div class="text-[11px] leading-snug text-stone-600">
					Small-business (&lt;20 staff) share of Australian GDP, 2006–2025 (ASBFEO)
				</div>
			</div>
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-stone-900">
					{smallBusiness.employmentShare.y2006}% → {smallBusiness.employmentShare.y2025}%
				</div>
				<div class="text-[11px] leading-snug text-stone-600">
					Small-business share of private-sector employment, 2006–2025
				</div>
			</div>
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-stone-900">
					{smallBusiness.shrankToNonEmployingFy26.toLocaleString('en-US')}
				</div>
				<div class="text-[11px] leading-snug text-stone-600">
					surviving businesses shrank from <em>employing</em> to <em>0 staff</em> in FY2025–26 alone (ABS)
				</div>
			</div>
		</div>
	{/if}

	<figcaption class="mt-3 border-t border-stone-200 pt-2 text-[11px] text-stone-500">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span>
				{#if mode === 'sme'}
					Source: ABS Counts of Australian Businesses (FY2025–26); ASBFEO Small Business Data Portal.
				{:else}
					Source: Harvard Growth Lab (<a
						href="https://dataverse.harvard.edu/dataset.xhtml?persistentId=doi:10.7910/DVN/XTAQMC"
						target="_blank"
						rel="noopener"
						class="underline decoration-stone-300 hover:text-stone-800"
					>Atlas of Economic Complexity</a>, HS92 continuous series, 1995–{economicComplexity.latestYear}).
				{/if}
			</span>
			<div class="flex items-center gap-2">
				{#if mode !== 'sme'}
					<button
						type="button"
						onclick={downloadCsv}
						class="rounded border border-stone-200 px-2 py-0.5 text-stone-600 hover:bg-stone-50 hover:text-stone-900"
					>
						Download CSV
					</button>
				{/if}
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
			<div class="mt-3 max-h-56 overflow-auto rounded border border-stone-200">
				<table class="w-full border-collapse text-left font-mono text-[11px]">
					<thead class="sticky top-0 bg-stone-100 text-stone-600">
						<tr>
							<th class="px-2.5 py-1.5 font-sans">Country</th>
							<th class="px-2.5 py-1.5 text-right">1995 rank</th>
							<th class="px-2.5 py-1.5 text-right">2024 rank</th>
							<th class="px-2.5 py-1.5 text-right">2024 SITC</th>
							<th class="px-2.5 py-1.5 text-right">ECI score</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-stone-100 bg-white text-stone-700">
						{#each economicComplexity.peers as p (p.code)}
							<tr class={p.code === 'AUS' ? 'bg-rose-50/70 font-semibold text-[#e3120b]' : ''}>
								<td class="px-2.5 py-1 font-sans">{p.name}</td>
								<td class="px-2.5 py-1 text-right">{p.rank1995 ? `#${p.rank1995}` : '—'}</td>
								<td class="px-2.5 py-1 text-right">#{p.rank2024}</td>
								<td class="px-2.5 py-1 text-right">{p.rankSitc2024 ? `#${p.rankSitc2024}` : '—'}</td>
								<td class="px-2.5 py-1 text-right">{p.eci2024 > 0 ? '+' : ''}{p.eci2024.toFixed(2)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</figcaption>
</figure>
