<script lang="ts">
	import { BarChart, Html, LineChart, Tooltip, defaultChartPadding } from 'layerchart';
	import rawData from './data.json';

	const { rbaCredit, apraBankBuckets, bisPrivateCredit, smallBusiness } = rawData;

	type ViewMode = 'share' | 'buckets' | 'bisPeers' | 'housingGdp';
	let mode = $state<ViewMode>('share');
	let splitInvestor = $state(false);
	let showData = $state(false);

	function parseUtcDate(s: string): Date {
		const [y, m, d] = s.split('-').map(Number);
		return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
	}

	const rows = $derived(
		rbaCredit.series.map((p) => ({
			date: parseUtcDate(p.date),
			dateStr: p.date,
			housingPct: p.housingPct,
			ownerOccPct: p.ownerOccPct,
			investorPct: p.investorPct,
			businessPct: p.businessPct,
			housingBn: p.housingBn,
			businessBn: p.businessBn,
			totalBn: p.totalBn
		}))
	);

	const cgtDate = parseUtcDate('1999-09-21');
	const crossoverDate = rbaCredit.crossover ? parseUtcDate(rbaCredit.crossover.date) : null;
	const latestRow = $derived(rows[rows.length - 1]);

	const shareSeries = $derived(
		splitInvestor
			? [
					{ key: 'housingPct', label: 'All housing', value: 'housingPct', color: '#e3120b' },
					{ key: 'ownerOccPct', label: 'Owner-occupier', value: 'ownerOccPct', color: '#f97316' },
					{ key: 'investorPct', label: 'Investor housing', value: 'investorPct', color: '#991b1b' },
					{ key: 'businessPct', label: 'Business', value: 'businessPct', color: '#076fa1' }
				]
			: [
					{ key: 'housingPct', label: 'Housing credit', value: 'housingPct', color: '#e3120b' },
					{ key: 'businessPct', label: 'Business credit', value: 'businessPct', color: '#076fa1' }
				]
	);

	const bucketRows = $derived(
		[...apraBankBuckets.buckets].sort((a, b) => a.sharePct - b.sharePct)
	);

	const bisRows = $derived(
		bisPrivateCredit.rows.map((r) => ({
			...r,
			barGroup: r.code === 'AU' ? 'aus' : ['NZ', 'GB'].includes(r.code) ? 'anglo' : 'peer'
		}))
	);

	const ausBis = $derived(bisPrivateCredit.rows.find((r) => r.code === 'AU'));

	const housingGdpRows = $derived(
		[...smallBusiness.housingToGdp].sort((a, b) => a.ratio - b.ratio)
	);

	function downloadCsv() {
		let csv = '';
		let filename = '';
		if (mode === 'bisPeers') {
			csv = ['code,country,period,household_gdp_pct,corporate_gdp_pct,household_share_private_credit_pct']
				.concat(
					bisPrivateCredit.rows.map(
						(r) =>
							`${r.code},"${r.country}",${r.period},${r.householdGdp},${r.corporateGdp},${r.householdSharePct}`
					)
				)
				.join('\n');
			filename = 'bis-ws-tc-household-share-private-credit.csv';
		} else if (mode === 'buckets') {
			csv = ['bucket,amount_aud_bn,share_pct,group']
				.concat(
					apraBankBuckets.buckets.map((b) => `"${b.label}",${b.amountBn},${b.sharePct},${b.group}`)
				)
				.join('\n');
			filename = 'apra-domestic-bank-lending-buckets-2026.csv';
		} else {
			csv = [
				'date,housing_pct,owner_occ_pct,investor_pct,business_pct,housing_aud_bn,business_aud_bn,total_aud_bn'
			]
				.concat(
					rbaCredit.series.map(
						(p) =>
							`${p.date},${p.housingPct},${p.ownerOccPct},${p.investorPct},${p.businessPct},${p.housingBn},${p.businessBn},${p.totalBn}`
					)
				)
				.join('\n');
			filename = 'rba-d2-housing-vs-business-credit.csv';
		}
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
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
				{#if mode === 'buckets'}
					Two-thirds strictly housing, three-quarters all real estate
				{:else if mode === 'bisPeers'}
					Australia ranks #1 in the developed world for household credit share
				{:else if mode === 'housingGdp'}
					Australia's housing stock is four times the size of its annual economy
				{:else}
					Housing swallowed Australia's banking system
				{/if}
			</div>
			<p class="mt-0.5 text-xs text-stone-500">
				{#if mode === 'buckets'}
					Share of Australian domestic non-financial bank lending (~A$3.98T), % · APRA MADIS Sep 2026 &amp; QPE Jun 2026
				{:else if mode === 'bisPeers'}
					Household credit as % of total non-financial private credit (all lenders: banks, MBS &amp; bonds) · BIS {bisPrivateCredit.latestPeriod}
				{:else if mode === 'housingGdp'}
					Total residential housing value as a multiple of nominal GDP · Latest available (2025–2026)
				{:else}
					Share of total Australian private-sector credit, % (seasonally adjusted) · 1990–Oct 2026
				{/if}
			</p>
		</div>

		<!-- View switcher -->
		<div class="flex flex-wrap items-center gap-0.5 rounded border border-stone-200 bg-stone-50 p-0.5 text-xs">
			<button
				type="button"
				onclick={() => (mode = 'share')}
				class="rounded px-2 py-1 transition-colors {mode === 'share'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Credit flip
			</button>
			<button
				type="button"
				onclick={() => (mode = 'buckets')}
				class="rounded px-2 py-1 transition-colors {mode === 'buckets'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Bank book
			</button>
			<button
				type="button"
				onclick={() => (mode = 'bisPeers')}
				class="rounded px-2 py-1 transition-colors {mode === 'bisPeers'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				OECD (BIS)
			</button>
			<button
				type="button"
				onclick={() => (mode = 'housingGdp')}
				class="rounded px-2 py-1 transition-colors {mode === 'housingGdp'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Housing / GDP
			</button>
		</div>
	</div>

	{#if mode === 'share'}
		<!-- Key legend + investor breakdown toggle -->
		<div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
			<div class="flex flex-wrap items-center gap-x-4 gap-y-1">
				<span class="inline-flex items-center gap-1.5 font-medium text-stone-800">
					<span class="h-0.5 w-4 bg-[#e3120b]"></span>
					Housing: <strong class="font-mono text-[#e3120b]">{rbaCredit.first.housingPct}% → {rbaCredit.latest.housingPct}%</strong>
				</span>
				<span class="inline-flex items-center gap-1.5 font-medium text-stone-800">
					<span class="h-0.5 w-4 bg-[#076fa1]"></span>
					Business: <strong class="font-mono text-[#076fa1]">{rbaCredit.first.businessPct}% → {rbaCredit.latest.businessPct}%</strong>
				</span>
			</div>
			<button
				type="button"
				onclick={() => (splitInvestor = !splitInvestor)}
				class="rounded-full border px-2.5 py-0.5 text-[11px] transition-colors {splitInvestor
					? 'border-rose-300 bg-rose-50 font-medium text-rose-800'
					: 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'}"
			>
				{splitInvestor ? 'Hide owner vs investor split' : 'Show owner vs investor split'}
			</button>
		</div>

		<div class="relative mt-3 h-[320px] w-full min-w-0 overflow-x-clip">
			<LineChart
				data={rows}
				x="date"
				series={shareSeries}
				yDomain={[0, 72]}
				padding={defaultChartPadding({ left: 38, right: 20, top: 20, bottom: 26 })}
				props={{
					spline: { strokeWidth: 2.25 },
					grid: { y: true, x: false, class: 'stroke-stone-200/80' },
					xAxis: { format: (d: Date) => String(d.getUTCFullYear()), tickLength: 4 },
					yAxis: { format: (v: number) => `${v}%`, ticks: 6 }
				}}
			>
				{#snippet aboveContext({ context })}
					<Html pointerEvents={false} zIndex={10}>
						{@const cgtX = Number(context.xScale(cgtDate))}
						{#if Number.isFinite(cgtX)}
							<div
								class="absolute top-0 bottom-0 border-l border-dashed border-stone-400/80"
								style:left="{cgtX}px"
							>
								<span
									class="absolute top-1 left-1.5 whitespace-nowrap rounded bg-white/90 px-1 text-[10px] font-medium text-stone-500"
								>
									1999: 50% CGT discount
								</span>
							</div>
						{/if}

						{#if crossoverDate && rbaCredit.crossover}
							{@const cx = Number(context.xScale(crossoverDate))}
							{@const cy = Number(context.yScale(rbaCredit.crossover.housingPct))}
							{#if Number.isFinite(cx) && Number.isFinite(cy)}
								<div
									class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-stone-900 ring-2 ring-white"
									style:left="{cx}px"
									style:top="{cy}px"
								></div>
								<div
									class="absolute whitespace-nowrap rounded border border-stone-200 bg-white/95 px-1.5 py-0.5 text-[10px] font-medium text-stone-800 shadow-2xs"
									style:left="{cx + 8}px"
									style:top="{cy + 6}px"
								>
									Apr 2001: housing overtakes business
								</div>
							{/if}
						{/if}

						{@const endX = Number(context.xScale(latestRow.date))}
						{@const hY = Number(context.yScale(latestRow.housingPct))}
						{@const bY = Number(context.yScale(latestRow.businessPct))}
						{#if Number.isFinite(endX) && Number.isFinite(hY) && Number.isFinite(bY)}
							<div
								class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e3120b] ring-2 ring-white"
								style:left="{endX}px"
								style:top="{hY}px"
							></div>
							<div
								class="absolute -translate-x-full -translate-y-full whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#e3120b]"
								style:left="{endX - 4}px"
								style:top="{hY - 6}px"
							>
								Housing {latestRow.housingPct}%
							</div>
							<div
								class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#076fa1] ring-2 ring-white"
								style:left="{endX}px"
								style:top="{bY}px"
							></div>
							<div
								class="absolute -translate-x-full whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#076fa1]"
								style:left="{endX - 4}px"
								style:top="{bY + 6}px"
							>
								Business {latestRow.businessPct}%
							</div>
						{/if}
					</Html>
				{/snippet}

				{#snippet tooltip()}
					<Tooltip.Root variant="none">
						{#snippet children({ data })}
							{#if data}
								<div class="rounded border border-stone-200 bg-white/95 px-2.5 py-2 text-xs shadow-md">
									<div class="mb-1 font-medium text-stone-800">{data.dateStr.slice(0, 7)}</div>
									<div class="space-y-0.5 font-mono text-[11px]">
										<div class="flex justify-between gap-4 text-[#e3120b]">
											<span>Housing</span>
											<strong>{data.housingPct}% (${Math.round(data.housingBn)}B)</strong>
										</div>
										{#if splitInvestor}
											<div class="flex justify-between gap-4 pl-2 text-stone-500">
												<span>↳ Owner-occ</span>
												<span>{data.ownerOccPct}%</span>
											</div>
											<div class="flex justify-between gap-4 pl-2 text-stone-500">
												<span>↳ Investor</span>
												<span>{data.investorPct}%</span>
											</div>
										{/if}
										<div class="flex justify-between gap-4 text-[#076fa1]">
											<span>Business</span>
											<strong>{data.businessPct}% (${Math.round(data.businessBn)}B)</strong>
										</div>
									</div>
								</div>
							{/if}
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</LineChart>
		</div>
	{:else if mode === 'buckets'}
		<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-600">
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#e3120b]"></span>
				<strong class="text-stone-900">Strictly housing ({apraBankBuckets.strictlyHousingPct}%)</strong>
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#f97316]"></span>
				Commercial real estate (+10.1% → <strong class="text-stone-900">{apraBankBuckets.allPropertyPct}%</strong> all property)
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#076fa1]"></span>
				Non-property business
			</span>
		</div>

		<div class="mt-3 h-[240px] w-full min-w-0">
			<BarChart
				data={bucketRows}
				orientation="horizontal"
				y="label"
				x="sharePct"
				xDomain={[0, 48]}
				xNice={false}
				c="group"
				cDomain={['housing', 'housing-dev', 'cre', 'business', 'other']}
				cRange={['#e3120b', '#dc2626', '#f97316', '#076fa1', '#cbd5e1']}
				seriesLayout="overlap"
				padding={defaultChartPadding({ left: 196, right: 24, top: 6, bottom: 26 })}
				props={{
					bars: { strokeWidth: 0, radius: 2 },
					grid: { x: true, y: false, class: 'stroke-stone-200/80' },
					xAxis: { format: (v: number) => `${v}%`, ticks: 6 }
				}}
			>
				{#snippet tooltip()}
					<Tooltip.Root variant="none">
						{#snippet children({ data })}
							{#if data}
								<div class="rounded border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
									<div class="font-semibold text-stone-900">{data.label}</div>
									<div class="mt-0.5 font-mono text-[11px] text-stone-700">
										<strong>{data.sharePct}%</strong> (A${Math.round(data.amountBn).toLocaleString('en-US')}B)
									</div>
								</div>
							{/if}
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</BarChart>
		</div>

		<div class="mt-2 grid gap-2 border-t border-stone-100 pt-3 sm:grid-cols-3">
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-[#e3120b]">70.5%</div>
				<div class="text-[11px] leading-snug text-stone-600">
					of <strong>CBA</strong>'s Australian loan book is residential mortgages alone (~78–80% incl. CRE, FY26)
				</div>
			</div>
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-stone-900">49.2%</div>
				<div class="text-[11px] leading-snug text-stone-600">
					of Australian small-business loans ($104.2B) are <strong>secured by a house</strong> (RBA D14)
				</div>
			</div>
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-stone-900">~75–80%</div>
				<div class="text-[11px] leading-snug text-stone-600">
					of new household mortgages fund <em>existing</em> dwellings rather than new builds (ABS)
				</div>
			</div>
		</div>
	{:else if mode === 'bisPeers'}
		<div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-stone-600">
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#e3120b]"></span>
				<strong class="text-stone-900">Australia ({ausBis?.householdSharePct ?? 64.8}%)</strong>
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#076fa1]"></span>
				Closest Anglosphere peers (NZ, UK)
			</span>
			<span class="inline-flex items-center gap-1.5">
				<span class="h-2.5 w-2.5 rounded-xs bg-[#94a3b8]"></span>
				Other major rich economies
			</span>
		</div>

		<div class="mt-3 h-[280px] w-full min-w-0">
			<BarChart
				data={bisRows}
				orientation="horizontal"
				y="country"
				x="householdSharePct"
				xDomain={[0, 72]}
				xNice={false}
				c="barGroup"
				cDomain={['aus', 'anglo', 'peer']}
				cRange={['#e3120b', '#076fa1', '#94a3b8']}
				seriesLayout="overlap"
				padding={defaultChartPadding({ left: 112, right: 24, top: 6, bottom: 26 })}
				props={{
					bars: { strokeWidth: 0, radius: 2 },
					grid: { x: true, y: false, class: 'stroke-stone-200/80' },
					xAxis: { format: (v: number) => `${v}%`, ticks: 6 }
				}}
			>
				{#snippet tooltip()}
					<Tooltip.Root variant="none">
						{#snippet children({ data })}
							{#if data}
								<div class="rounded border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
									<div class="font-semibold text-stone-900">{data.country} ({data.period})</div>
									<div class="mt-0.5 font-mono text-[11px] text-stone-700">
										Household share: <strong>{data.householdSharePct}%</strong> of private credit
									</div>
									<div class="font-mono text-[10px] text-stone-500">
										Households {data.householdGdp}% GDP · Corporations {data.corporateGdp}% GDP
									</div>
								</div>
							{/if}
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</BarChart>
		</div>

		<p class="mt-1 text-[11px] text-stone-500">
			Why BIS economy-wide credit? On commercial bank books alone, US mortgages look artificially small (18.8%) because ~66% sit in Fannie/Freddie/Ginnie MBS. Including all lenders (banks, MBS, and corporate bonds) puts US household credit at ~48% — still well below Australia's {ausBis?.householdSharePct ?? 64.8}%.
		</p>
	{:else}
		<div class="mt-4 h-[210px] w-full min-w-0">
			<BarChart
				data={housingGdpRows}
				orientation="horizontal"
				y="country"
				x="ratio"
				xDomain={[0, 4.6]}
				xNice={false}
				c="country"
				cDomain={['Australia', 'United Kingdom', 'Canada', 'United States']}
				cRange={['#e3120b', '#94a3b8', '#94a3b8', '#94a3b8']}
				seriesLayout="overlap"
				padding={defaultChartPadding({ left: 108, right: 32, top: 8, bottom: 26 })}
				props={{
					bars: { strokeWidth: 0, radius: 2 },
					grid: { x: true, y: false, class: 'stroke-stone-200/80' },
					xAxis: { format: (v: number) => `${v}× GDP`, ticks: 5 }
				}}
			>
				{#snippet tooltip()}
					<Tooltip.Root variant="none">
						{#snippet children({ data })}
							{#if data}
								<div class="max-w-xs rounded border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
									<div class="font-semibold text-stone-900">{data.country}: {data.ratio}× GDP</div>
									<div class="mt-0.5 text-[11px] text-stone-500">{data.note}</div>
								</div>
							{/if}
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</BarChart>
		</div>

		<!-- SME collateral callout strip -->
		<div class="mt-3 grid gap-2 border-t border-stone-100 pt-3 sm:grid-cols-3">
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-[#e3120b]">~{smallBusiness.smeCollateral.residentialBackedPct}%</div>
				<div class="text-[11px] leading-snug text-stone-600">
					of Australian SME credit is secured against <strong>residential property</strong> (RBA)
				</div>
			</div>
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-stone-900">&lt;{smallBusiness.smeCollateral.unsecuredPct}%</div>
				<div class="text-[11px] leading-snug text-stone-600">
					of SME bank lending is unsecured (vs ~95% collateralised)
				</div>
			</div>
			<div class="rounded bg-stone-50 px-3 py-2">
				<div class="font-mono text-base font-bold text-stone-900">+{smallBusiness.smeCollateral.unsecuredRatePenaltyBps} bps</div>
				<div class="text-[11px] leading-snug text-stone-600">
					interest-rate penalty on unsecured SME loans vs house-backed loans
				</div>
			</div>
		</div>
	{/if}

	<!-- Editorial source footer -->
	<figcaption class="mt-3 border-t border-stone-200 pt-2 text-[11px] text-stone-500">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span>
				{#if mode === 'bisPeers'}
					Source: Bank for International Settlements (<a
						href="https://data.bis.org/"
						target="_blank"
						rel="noopener"
						class="underline decoration-stone-300 hover:text-stone-800"
					>BIS WS_TC</a>, all lenders, {bisPrivateCredit.latestPeriod}).
				{:else if mode === 'buckets'}
					Source: APRA Monthly ADI Statistics (Sep 2026); APRA Quarterly Property Exposures (Jun 2026); RBA Table D14; CBA FY26.
				{:else}
					Source: Reserve Bank of Australia (<a
						href="https://www.rba.gov.au/statistics/tables/csv/d2-data.csv"
						target="_blank"
						rel="noopener"
						class="underline decoration-stone-300 hover:text-stone-800"
					>Table D2</a>, pub. {rbaCredit.publicationDate}); RBA Bulletin; ABS; US Fed Z.1.
				{/if}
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
			<div class="mt-3 max-h-56 overflow-auto rounded border border-stone-200">
				{#if mode === 'bisPeers'}
					<table class="w-full border-collapse text-left font-mono text-[11px]">
						<thead class="sticky top-0 bg-stone-100 text-stone-600">
							<tr>
								<th class="px-2.5 py-1.5 font-sans">Country</th>
								<th class="px-2.5 py-1.5 text-right">Quarter</th>
								<th class="px-2.5 py-1.5 text-right">Households % GDP</th>
								<th class="px-2.5 py-1.5 text-right">Corps % GDP</th>
								<th class="px-2.5 py-1.5 text-right">Household share</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-stone-100 bg-white text-stone-700">
							{#each [...bisPrivateCredit.rows].reverse() as row (row.code)}
								<tr class={row.code === 'AU' ? 'bg-rose-50/70 font-semibold text-[#e3120b]' : ''}>
									<td class="px-2.5 py-1 font-sans">{row.country}</td>
									<td class="px-2.5 py-1 text-right">{row.period}</td>
									<td class="px-2.5 py-1 text-right">{row.householdGdp}%</td>
									<td class="px-2.5 py-1 text-right">{row.corporateGdp}%</td>
									<td class="px-2.5 py-1 text-right">{row.householdSharePct}%</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{:else if mode === 'buckets'}
					<table class="w-full border-collapse text-left font-mono text-[11px]">
						<thead class="sticky top-0 bg-stone-100 text-stone-600">
							<tr>
								<th class="px-2.5 py-1.5 font-sans">Domestic Bank Lending Bucket</th>
								<th class="px-2.5 py-1.5 text-right">A$ Billions</th>
								<th class="px-2.5 py-1.5 text-right">Share</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-stone-100 bg-white text-stone-700">
							{#each apraBankBuckets.buckets as b (b.id)}
								<tr>
									<td class="px-2.5 py-1 font-sans">{b.label}</td>
									<td class="px-2.5 py-1 text-right">${b.amountBn.toLocaleString('en-US')}B</td>
									<td class="px-2.5 py-1 text-right font-semibold">{b.sharePct}%</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{:else}
					<table class="w-full border-collapse text-left font-mono text-[11px]">
						<thead class="sticky top-0 bg-stone-100 text-stone-600">
							<tr>
								<th class="px-2.5 py-1.5">Date</th>
								<th class="px-2.5 py-1.5 text-right">Housing %</th>
								<th class="px-2.5 py-1.5 text-right">Investor %</th>
								<th class="px-2.5 py-1.5 text-right">Business %</th>
								<th class="px-2.5 py-1.5 text-right">Housing ($B)</th>
								<th class="px-2.5 py-1.5 text-right">Business ($B)</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-stone-100 bg-white text-stone-700">
							{#each [...rbaCredit.series].reverse().slice(0, 60) as row (row.date)}
								<tr>
									<td class="px-2.5 py-1">{row.date.slice(0, 7)}</td>
									<td class="px-2.5 py-1 text-right font-semibold text-[#e3120b]">{row.housingPct.toFixed(1)}%</td>
									<td class="px-2.5 py-1 text-right text-stone-500">{row.investorPct.toFixed(1)}%</td>
									<td class="px-2.5 py-1 text-right font-semibold text-[#076fa1]">{row.businessPct.toFixed(1)}%</td>
									<td class="px-2.5 py-1 text-right">${Math.round(row.housingBn).toLocaleString('en-US')}B</td>
									<td class="px-2.5 py-1 text-right">${Math.round(row.businessBn).toLocaleString('en-US')}B</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{/if}
			</div>
		{/if}
	</figcaption>
</figure>
