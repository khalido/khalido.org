<script lang="ts">
	import { BarChart, Tooltip, defaultChartPadding } from 'layerchart';
	import rawData from './data.json';

	const { incomePercentiles, sydneyIncomeMultiplier, houseBenchmarks, demographiaBenchmarks, history } =
		rawData;

	let incomePct = $state(50);
	let housePrice = $state(1403117); // Sydney median house (Nov 2026)
	let incomeBasis = $state<'gross' | 'disposable'>('gross');
	let regionScale = $state<'aus' | 'sydney'>('aus');
	let showData = $state(false);

	// Interpolate smoothly between reported Grattan 2026 income percentiles
	const incomeInfo = $derived.by(() => {
		const pts = incomePercentiles;
		let lower = pts[0];
		let upper = pts[pts.length - 1];
		for (let i = 0; i < pts.length; i++) {
			if (pts[i].p <= incomePct) lower = pts[i];
			if (pts[i].p >= incomePct) {
				upper = pts[i];
				break;
			}
		}
		const exact = lower.p === upper.p ? lower : null;
		const frac = exact ? 0 : (incomePct - lower.p) / (upper.p - lower.p);
		const baseVal = exact
			? exact[incomeBasis]
			: lower[incomeBasis] + frac * (upper[incomeBasis] - lower[incomeBasis]);
		const scaled = regionScale === 'sydney' ? baseVal * sydneyIncomeMultiplier : baseVal;
		const isReported = Boolean(exact?.reported) && regionScale === 'aus';
		return {
			amount: Math.round(scaled / 1000) * 1000,
			isReported
		};
	});

	const multiple = $derived(incomeInfo.amount > 0 ? housePrice / incomeInfo.amount : 0);

	const rating = $derived.by(() => {
		if (multiple <= 3.0) return { label: 'Affordable', cls: 'bg-emerald-100 text-emerald-800' };
		if (multiple <= 4.0) return { label: 'Moderately unaffordable', cls: 'bg-lime-100 text-lime-800' };
		if (multiple <= 5.0) return { label: 'Seriously unaffordable', cls: 'bg-amber-100 text-amber-800' };
		if (multiple < 9.0) return { label: 'Severely unaffordable', cls: 'bg-orange-100 text-orange-800' };
		return { label: 'Impossibly unaffordable', cls: 'bg-rose-100 text-rose-800' };
	});

	// Closest matching historical Australian median-multiple quarter
	const historicalMatch = $derived.by(() => {
		const series = history.australia;
		const peak = history.peak;
		if (multiple > peak.ausMultiple) {
			return `Above Australia's all-time median peak (${peak.ausMultiple.toFixed(1)}× in ${peak.period})`;
		}
		// Find latest pre-peak quarter where Australia's median multiple was at or below this ratio
		let match = series[0];
		for (const pt of series) {
			if (pt.ausMultiple <= multiple) match = pt;
		}
		return `Roughly what a median Aussie earner paid in ${match.period.slice(0, 4)} (${match.ausMultiple.toFixed(1)}×)`;
	});

	// Approximate NSW standard transfer (stamp) duty (2025–26 brackets, non-FHB)
	function nswStampDuty(price: number): number {
		if (price <= 372000) return Math.round(price * 0.032);
		if (price <= 1240000) return Math.round(11156 + (price - 372000) * 0.045);
		if (price <= 3721000) return Math.round(50216 + (price - 1240000) * 0.055);
		return Math.round(186671 + (price - 3721000) * 0.07);
	}

	// Deposit, NSW stamp duty, & mortgage servicing check (80% LVR, 30yr @ 6.25% p.a.)
	const mortgageStats = $derived.by(() => {
		const deposit = housePrice * 0.2;
		const stampDuty = nswStampDuty(housePrice);
		const upfrontCash = deposit + stampDuty;
		const loan = housePrice * 0.8;
		const r = 0.0625 / 12;
		const n = 360;
		const monthly = (loan * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1);
		const annualRepayment = monthly * 12;
		const sharePct = incomeInfo.amount > 0 ? (annualRepayment / incomeInfo.amount) * 100 : 0;
		return {
			deposit,
			stampDuty,
			upfrontCash,
			monthly,
			sharePct
		};
	});

	const matchedHouse = $derived.by(() => {
		let best = houseBenchmarks[0];
		let bestDiff = Infinity;
		for (const b of houseBenchmarks) {
			const diff = Math.abs(b.price - housePrice);
			if (diff < bestDiff) {
				bestDiff = diff;
				best = b;
			}
		}
		return bestDiff <= 45000 ? best : null;
	});

	// Horizontal BarChart comparison against Demographia 2026 peers
	const comparisonRows = $derived.by(() => {
		const peerIds = ['usa', 'gbr', 'can', 'nzl', 'lon', 'aus', 'van', 'syd'];
		const peers = demographiaBenchmarks
			.filter((b) => peerIds.includes(b.id))
			.map((b) => ({
				label: b.label,
				multiple: b.multiple,
				barGroup: b.label.includes('Australia') || b.label === 'Sydney' ? 'aus' : 'peer'
			}));
		peers.push({
			label: `Your slider (P${incomePct})`,
			multiple: Number(multiple.toFixed(1)),
			barGroup: 'you'
		});
		return peers.sort((a, b) => a.multiple - b.multiple);
	});

	const maxBarX = $derived(Math.max(15, Math.ceil(Math.max(...comparisonRows.map((r) => r.multiple)) + 1)));

	const presets = [
		{ label: 'Median buys Aus median', pct: 50, price: 867834 },
		{ label: 'Median buys Sydney house', pct: 50, price: 1403117 },
		{ label: '90th buys Sydney house', pct: 90, price: 1403117 },
		{ label: '90th buys prestige (~90th)', pct: 90, price: 3400000 },
		{ label: 'Feb 2026 Sydney peak', pct: 50, price: 1624500 }
	];

	function fmtAud(n: number): string {
		if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
		return `$${Math.round(n / 1000).toLocaleString('en-US')}k`;
	}
</script>

<figure class="not-prose my-8 border-t border-stone-300 bg-white pt-0 pb-4">
	<!-- Economist-style crimson editorial tab -->
	<div class="mb-3 h-1.5 w-9 bg-[#e3120b]"></div>

	<div class="flex flex-wrap items-start justify-between gap-2">
		<div class="max-w-xl">
			<div class="text-[17px] font-bold leading-snug tracking-tight text-stone-950">
				Even a top-10% household faces a steep multiple in Sydney
			</div>
			<p class="mt-0.5 text-xs text-stone-500">
				House price ÷ annual household income (2026 AUD) · Slide income percentile and dwelling price to compare against Demographia 2026 peers
			</p>
		</div>
		<div class="flex items-center gap-1.5 text-xs">
			<button
				type="button"
				onclick={() => (incomeBasis = incomeBasis === 'gross' ? 'disposable' : 'gross')}
				class="rounded border border-stone-200 bg-stone-50 px-2 py-1 text-stone-700 hover:bg-stone-100"
			>
				Income: <strong>{incomeBasis}</strong>
			</button>
			<button
				type="button"
				onclick={() => (regionScale = regionScale === 'aus' ? 'sydney' : 'aus')}
				title="ABS 2021 Census: Greater Sydney median household income is 1.19× Australia"
				class="rounded border border-stone-200 bg-stone-50 px-2 py-1 text-stone-700 hover:bg-stone-100"
			>
				Scale: <strong>{regionScale === 'aus' ? 'Australia' : 'Sydney (×1.19)'}</strong>
			</button>
		</div>
	</div>

	<!-- Quick preset scenarios -->
	<div class="mt-3 flex flex-wrap gap-1.5">
		{#each presets as p (p.label)}
			{@const active = incomePct === p.pct && Math.abs(housePrice - p.price) < 20000}
			<button
				type="button"
				onclick={() => {
					incomePct = p.pct;
					housePrice = p.price;
				}}
				class="rounded-full border px-2.5 py-1 text-xs transition-colors {active
					? 'border-stone-900 bg-stone-900 text-white'
					: 'border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-300 hover:text-stone-900'}"
			>
				{p.label}
			</button>
		{/each}
	</div>

	<!-- Two sliders -->
	<div class="mt-5 grid gap-4 sm:grid-cols-2">
		<label class="block rounded-lg border border-stone-200/80 bg-stone-50/50 p-3">
			<div class="flex items-baseline justify-between gap-2 text-xs">
				<span class="font-medium text-stone-700">Household income percentile</span>
				<span class="font-mono text-sm font-semibold text-stone-900">
					P{incomePct} · {fmtAud(incomeInfo.amount)}/yr
				</span>
			</div>
			<input
				type="range"
				min={10}
				max={95}
				step={5}
				bind:value={incomePct}
				class="mt-2.5 w-full accent-blue-700"
			/>
			<div class="mt-1 flex justify-between text-[11px] text-stone-400">
				<span>10th ($32k)</span>
				<span>50th ($127k)</span>
				<span>90th ($310k)</span>
				<span>95th ($387k)</span>
			</div>
			{#if !incomeInfo.isReported}
				<div class="mt-1 text-[10px] text-stone-400">
					{regionScale === 'sydney'
						? 'Scaled from Grattan 2026 national percentiles via ABS 2021 Census Sydney ratio (1.19×).'
						: 'Interpolated between reported Grattan 2026 percentiles.'}
				</div>
			{/if}
		</label>

		<label class="block rounded-lg border border-stone-200/80 bg-stone-50/50 p-3">
			<div class="flex items-baseline justify-between gap-2 text-xs">
				<span class="font-medium text-stone-700">Dwelling purchase price</span>
				<span class="font-mono text-sm font-semibold text-stone-900">
					{fmtAud(housePrice)}
				</span>
			</div>
			<input
				type="range"
				min={500000}
				max={3800000}
				step={25000}
				bind:value={housePrice}
				class="mt-2.5 w-full accent-rose-600"
			/>
			<div class="mt-1 flex justify-between text-[11px] text-stone-400">
				<span>$500k</span>
				<span>Aus $868k</span>
				<span>Syd $1.40M</span>
				<span>$3.8M</span>
			</div>
			{#if matchedHouse}
				<div class="mt-1 text-[10px] text-stone-500">
					Near: <strong>{matchedHouse.label}</strong>
					{#if matchedHouse.tier === 'illustrative'}
						<span class="text-stone-400">(illustrative tier)</span>
					{/if}
				</div>
			{/if}
		</label>
	</div>

	<!-- Key computed callout strip -->
	<div class="mt-4 grid gap-3 rounded-lg border border-stone-200 bg-stone-50/70 p-3.5 sm:grid-cols-3">
		<div>
			<div class="text-[11px] font-medium uppercase tracking-wide text-stone-400">
				Price-to-income multiple
			</div>
			<div class="mt-1 flex items-baseline gap-2">
				<span class="font-mono text-2xl font-bold text-stone-900">{multiple.toFixed(1)}×</span>
				<span class="rounded px-1.5 py-0.5 text-[10px] font-medium {rating.cls}">
					{rating.label}
				</span>
			</div>
		</div>

		<div>
			<div class="text-[11px] font-medium uppercase tracking-wide text-stone-400">
				Historical equivalent
			</div>
			<div class="mt-1 text-xs leading-snug text-stone-700">
				{historicalMatch}
			</div>
		</div>

		<div>
			<div class="text-[11px] font-medium uppercase tracking-wide text-stone-400">
				80% LVR @ 6.25% (30yr)
			</div>
			<div class="mt-1 text-xs text-stone-700">
				<span
					class="font-mono font-semibold {mortgageStats.sharePct > 30
						? 'text-[#e3120b]'
						: 'text-emerald-700'}"
				>
					{mortgageStats.sharePct.toFixed(0)}% of {incomeBasis} income
				</span>
				<span class="block text-[11px] text-stone-500">
					~${Math.round(mortgageStats.monthly).toLocaleString('en-US')}/mo · Upfront cash: <strong class="font-mono text-stone-700">{fmtAud(mortgageStats.upfrontCash)}</strong> ({fmtAud(mortgageStats.deposit)} + {fmtAud(mortgageStats.stampDuty)} NSW duty)
				</span>
			</div>
		</div>
	</div>

	<!-- Horizontal LayerChart 2.16 comparison against rich countries -->
	<div class="mt-5 text-xs font-medium text-stone-600">
		How {multiple.toFixed(1)}× compares to Demographia 2026 median multiples (rich-country peers)
	</div>
	<div class="mt-2 h-[250px] w-full min-w-0">
		<BarChart
			data={comparisonRows}
			orientation="horizontal"
			y="label"
			x="multiple"
			xDomain={[0, maxBarX]}
			xNice={false}
			c="barGroup"
			cDomain={['you', 'aus', 'peer']}
			cRange={['#e3120b', '#076fa1', '#cbd5e1']}
			seriesLayout="overlap"
			padding={defaultChartPadding({ left: 138, right: 28, top: 6, bottom: 24 })}
			props={{
				bars: { strokeWidth: 0, radius: 2 },
				grid: { x: true, y: false, class: 'stroke-stone-200/80' },
				xAxis: { format: (v: number) => `${v}×`, ticks: 5 }
			}}
		>
			{#snippet tooltip()}
				<Tooltip.Root variant="none">
					{#snippet children({ data })}
						{#if data}
							<div class="rounded-md border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
								<div class="font-medium text-stone-800">{data.label}</div>
								<div class="mt-0.5 font-mono font-semibold text-stone-900">
									{Number(data.multiple).toFixed(1)}× income
								</div>
							</div>
						{/if}
					{/snippet}
				</Tooltip.Root>
			{/snippet}
		</BarChart>
	</div>

	<!-- Inspect source tables drawer -->
	<figcaption class="mt-3 border-t border-stone-200 pt-2 text-[11px] text-stone-500">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span>Sources: Grattan Institute (May 2026, HILDA); Cotality HVI (Nov 2026); Demographia 2026; Revenue NSW duty brackets.</span>
			<button
				type="button"
				onclick={() => (showData = !showData)}
				aria-expanded={showData}
				class="rounded border border-stone-200 px-2 py-0.5 font-medium text-stone-700 hover:bg-stone-50"
			>
				{showData ? 'Hide data' : 'Inspect data'}
			</button>
		</div>

		{#if showData}
			<div class="mt-3 grid gap-3 sm:grid-cols-2">
				<div class="overflow-hidden rounded-lg border border-stone-200">
					<div class="border-b border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700">
						Australian household income (2026 AUD)
					</div>
					<table class="w-full border-collapse text-left font-mono text-[11px]">
						<thead class="bg-stone-50/70 text-stone-500">
							<tr>
								<th class="px-2.5 py-1">Pct</th>
								<th class="px-2.5 py-1 text-right">Gross</th>
								<th class="px-2.5 py-1 text-right">Disp.</th>
								<th class="px-2.5 py-1 text-right">Source</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-stone-100 text-stone-700">
							{#each incomePercentiles as row (row.p)}
								<tr>
									<td class="px-2.5 py-1">P{row.p}</td>
									<td class="px-2.5 py-1 text-right">{fmtAud(row.gross)}</td>
									<td class="px-2.5 py-1 text-right">{fmtAud(row.disposable)}</td>
									<td class="px-2.5 py-1 text-right font-sans text-[10px]">
										<span class={row.reported ? 'text-emerald-700' : 'text-amber-700'}>
											{row.reported ? 'Grattan' : 'Interp.'}
										</span>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>

				<div class="overflow-hidden rounded-lg border border-stone-200">
					<div class="border-b border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700">
						Dwelling price benchmarks (AUD)
					</div>
					<table class="w-full border-collapse text-left text-[11px]">
						<thead class="bg-stone-50/70 text-stone-500">
							<tr>
								<th class="px-2.5 py-1">Benchmark</th>
								<th class="px-2.5 py-1 text-right font-mono">Price</th>
								<th class="px-2.5 py-1 text-right">Type</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-stone-100 text-stone-700">
							{#each houseBenchmarks as b (b.id)}
								<tr>
									<td class="px-2.5 py-1">{b.label}</td>
									<td class="px-2.5 py-1 text-right font-mono">{fmtAud(b.price)}</td>
									<td class="px-2.5 py-1 text-right text-[10px]">
										<span class={b.tier === 'verified' ? 'text-emerald-700' : 'text-amber-700'}>
											{b.tier}
										</span>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</div>
		{/if}
	</figcaption>
</figure>
