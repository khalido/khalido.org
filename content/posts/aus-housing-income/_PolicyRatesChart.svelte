<script lang="ts">
	import { Html, LineChart, Tooltip, defaultChartPadding } from 'layerchart';
	import rawData from './data.json';

	const { policyRates } = rawData;

	type RangeMode = 'recent' | 'long';
	let range = $state<RangeMode>('recent');
	let activeCodes = $state<string[]>(['AU', 'US', 'CA', 'GB']);
	let showData = $state(false);

	const BANK_META = [
		{ code: 'AU', label: 'Australia (RBA)', short: 'AU', color: '#e3120b' },
		{ code: 'US', label: 'United States (Fed)', short: 'US', color: '#076fa1' },
		{ code: 'GB', label: 'United Kingdom (BoE)', short: 'UK', color: '#d97706' },
		{ code: 'CA', label: 'Canada (BoC)', short: 'CA', color: '#0d9488' },
		{ code: 'NZ', label: 'New Zealand (RBNZ)', short: 'NZ', color: '#7c3aed' },
		{ code: 'XM', label: 'Euro area (ECB)', short: 'EA', color: '#64748b' },
		{ code: 'JP', label: 'Japan (BoJ)', short: 'JP', color: '#0891b2' }
	] as const;

	type BankCode = (typeof BANK_META)[number]['code'];

	interface RateRow {
		period: string;
		date: Date;
		AU?: number;
		US?: number;
		GB?: number;
		CA?: number;
		NZ?: number;
		XM?: number;
		JP?: number;
	}

	function parseUtcDate(s: string): Date {
		const [y, m, d] = s.split('-').map(Number);
		return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
	}

	const allRows: RateRow[] = policyRates.series.map((p) => ({
		...p,
		date: parseUtcDate(p.date)
	}));

	const rows = $derived(
		range === 'recent' ? allRows.filter((r) => r.period >= '2020-01') : allRows
	);

	const activeMeta = $derived(BANK_META.filter((b) => activeCodes.includes(b.code)));

	const series = $derived(
		activeMeta.map((b) => ({
			key: b.code,
			label: b.label,
			value: b.code,
			color: b.color
		}))
	);

	const yMax = $derived(range === 'recent' ? 6 : 18);
	const latestRow = $derived(rows[rows.length - 1]);

	function toggleBank(code: string) {
		if (activeCodes.includes(code)) {
			if (activeCodes.length === 1) return;
			activeCodes = activeCodes.filter((c) => c !== code);
		} else {
			activeCodes = [...activeCodes, code];
		}
	}

	function downloadCsv() {
		const cols = activeMeta.map((b) => b.code);
		const csv = ['month,' + cols.join(',')]
			.concat(rows.map((r) => [r.period, ...cols.map((c) => r[c] ?? '')].join(',')))
			.join('\n');
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `bis-central-bank-policy-rates-${range}.csv`;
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
				{#if range === 'recent'}
					Australia led the 2026 rate-hiking turn — and the US Fed just followed
				{:else}
					Thirty years of falling interest rates turbocharged house multiples
				{/if}
			</div>
			<p class="mt-0.5 text-xs text-stone-500">
				Central bank policy rates, % · {range === 'recent' ? '2020–Dec 2026' : '1990–Dec 2026'} (RBA 4.85%, US Fed 4.00–4.25% midpoint 4.125%)
			</p>
		</div>

		<div class="flex items-center gap-0.5 rounded border border-stone-200 bg-stone-50 p-0.5 text-xs">
			<button
				type="button"
				onclick={() => (range = 'recent')}
				class="rounded px-2.5 py-1 transition-colors {range === 'recent'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				2020–2026
			</button>
			<button
				type="button"
				onclick={() => (range = 'long')}
				class="rounded px-2.5 py-1 transition-colors {range === 'long'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				1990–2026
			</button>
		</div>
	</div>

	<!-- Toggleable central banks -->
	<div class="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
		{#each BANK_META as bank (bank.code)}
			{@const on = activeCodes.includes(bank.code)}
			{@const latestVal = policyRates.latest[bank.code as BankCode]}
			<button
				type="button"
				onclick={() => toggleBank(bank.code)}
				class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 transition-colors {on
					? 'border-stone-300 bg-stone-100 font-medium text-stone-900'
					: 'border-stone-200 bg-white text-stone-400 hover:border-stone-300 hover:text-stone-600'}"
			>
				<span
					class="h-2 w-2 rounded-full"
					style:background-color={on ? bank.color : '#d6d3d1'}
				></span>
				<span>{bank.label}</span>
				{#if typeof latestVal === 'number'}
					<span class="font-mono text-[10px] text-stone-500">{latestVal.toFixed(2)}%</span>
				{/if}
			</button>
		{/each}
	</div>

	<div class="relative mt-3 h-[300px] w-full min-w-0 overflow-x-clip">
		<LineChart
			data={rows}
			x="date"
			{series}
			yDomain={[0, yMax]}
			padding={defaultChartPadding({ left: 38, right: 24, top: 18, bottom: 26 })}
			props={{
				spline: { strokeWidth: 2.1 },
				grid: { y: true, x: false, class: 'stroke-stone-200/80' },
				xAxis: { format: (d: Date) => String(d.getUTCFullYear()), tickLength: 4 },
				yAxis: { format: (v: number) => `${v}%`, ticks: 6 }
			}}
		>
			{#snippet aboveContext({ context })}
				<Html pointerEvents={false} zIndex={10}>
					{#if latestRow}
						{@const endX = Number(context.xScale(latestRow.date))}
						{#if activeCodes.includes('AU') && typeof latestRow.AU === 'number'}
							{@const auY = Number(context.yScale(latestRow.AU))}
							{#if Number.isFinite(endX) && Number.isFinite(auY)}
								<div
									class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#e3120b] ring-2 ring-white"
									style:left="{endX}px"
									style:top="{auY}px"
								></div>
								<div
									class="absolute -translate-x-full -translate-y-full whitespace-nowrap rounded border border-rose-200 bg-white/95 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#e3120b]"
									style:left="{endX - 4}px"
									style:top="{auY - 6}px"
								>
									RBA {latestRow.AU.toFixed(2)}%
								</div>
							{/if}
						{/if}
						{#if range === 'recent' && activeCodes.includes('US') && typeof latestRow.US === 'number'}
							{@const usY = Number(context.yScale(latestRow.US))}
							{#if Number.isFinite(endX) && Number.isFinite(usY)}
								<div
									class="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#076fa1] ring-2 ring-white"
									style:left="{endX}px"
									style:top="{usY}px"
								></div>
								<div
									class="absolute -translate-x-full whitespace-nowrap rounded border border-sky-200 bg-white/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#076fa1]"
									style:left="{endX - 4}px"
									style:top="{usY + 6}px"
								>
									Fed {latestRow.US.toFixed(2)}% (Dec 9)
								</div>
							{/if}
						{/if}
					{/if}
				</Html>
			{/snippet}

			{#snippet tooltip({ context })}
				<Tooltip.Root variant="none">
					{#snippet children({ data })}
						{#if data}
							<div class="rounded border border-stone-200 bg-white/95 px-2.5 py-2 text-xs shadow-md">
								<div class="mb-1 font-medium text-stone-800">{data.period}</div>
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
												<strong class="text-stone-900">{val.toFixed(2)}%</strong>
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

	<figcaption class="mt-3 border-t border-stone-200 pt-2 text-[11px] text-stone-500">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span>
				Source: BIS Central Bank Policy Rates (<a
					href="https://data.bis.org/"
					target="_blank"
					rel="noopener"
					class="underline decoration-stone-300 hover:text-stone-800"
				>WS_CBPOL</a>, 1990–Nov 2026) + Dec 2026 RBA &amp; Fed decisions.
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
				<table class="w-full border-collapse text-left font-mono text-[11px]">
					<thead class="sticky top-0 bg-stone-100 text-stone-600">
						<tr>
							<th class="px-2.5 py-1.5">Month</th>
							{#each activeMeta as b (b.code)}
								<th class="px-2.5 py-1.5 text-right">{b.short}</th>
							{/each}
						</tr>
					</thead>
					<tbody class="divide-y divide-stone-100 bg-white text-stone-700">
						{#each [...rows].reverse().slice(0, 48) as row (row.period)}
							<tr>
								<td class="px-2.5 py-1">{row.period}</td>
								{#each activeMeta as b (b.code)}
									<td class="px-2.5 py-1 text-right">
										{typeof row[b.code] === 'number' ? `${row[b.code]?.toFixed(2)}%` : '—'}
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</figcaption>
</figure>
