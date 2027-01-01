<script lang="ts">
	import { onMount } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import {
		AreaChart,
		Axis,
		Chart,
		Grid,
		Highlight,
		Html,
		Svg,
		Tooltip,
		defaultChartPadding
	} from 'layerchart';

	interface MonthlyPoint {
		date: Date;
		dateStr: string;
		value: number; // inflation-adjusted (2026 USD)
		nominal: number;
	}

	interface DailyBar {
		date: Date;
		dateStr: string;
		open: number;
		high: number;
		low: number;
		close: number;
		isSpot?: boolean;
	}

	interface RawOilEvent {
		id: string;
		date: string;
		tier: 'primary' | 'secondary';
		shortLabel: string;
		label: string;
		detail: string;
		href?: string;
		hrefLabel?: string;
		labelOffset?: { x: number; y: number };
	}

	interface PlottedEvent extends RawOilEvent {
		plotDate: Date;
		value: number;
		nominal: number;
	}

	interface CachedEia {
		fetchedAt: string;
		rows: Array<{ period: string; value: number }>;
	}

	const EIA_CACHE_KEY = 'khalido:oil-eia:v1';
	const EIA_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
	const EIA_URL =
		'https://api.eia.gov/v2/petroleum/pri/spt/data/?api_key=DEMO_KEY&frequency=daily&data[0]=value&facets[series][]=RBRTE&sort[0][column]=period&sort[0][direction]=desc&length=120';

	let loading = $state(true);
	let syncing = $state(false);
	let error = $state<string | null>(null);
	let syncNote = $state<string | null>(null);
	let dataSource = $state<'snapshot' | 'eia'>('snapshot');
	let lastCheckedAt = $state<string>('');
	let selectedEventId = $state<string | null>(null);

	let brentMonthly = $state<MonthlyPoint[]>([]);
	let brentDaily = $state<DailyBar[]>([]);
	let rawEvents = $state<RawOilEvent[]>([]);

	// Snapshot baselines (so background EIA merge never mutates base state awkwardly)
	let baseMonthly: MonthlyPoint[] = [];
	let baseDaily: DailyBar[] = [];
	let latestCpi = 337.476;
	let cpiByDate: Record<string, number> = {};

	function parseUtcDate(str: string): Date {
		const [y, m, d] = str.split('-').map(Number);
		return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
	}

	function formatMonthYear(d: Date): string {
		return d.toLocaleDateString('en-US', {
			month: 'short',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}

	function formatShortDay(str: string): string {
		return parseUtcDate(str).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
	}

	function formatLongDay(str: string): string {
		return parseUtcDate(str).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}

	function formatCheckedTime(iso: string): string {
		if (!iso) return '';
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return '';
		const mins = Math.round((Date.now() - d.getTime()) / 60000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins}m ago`;
		const hrs = Math.round(mins / 60);
		if (hrs < 24) return `${hrs}h ago`;
		return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
	}

	function applyEiaRows(rows: Array<{ period: string; value: number }>, fetchedAt: string) {
		if (!rows.length) return 0;

		const latestSnapshotDaily = baseDaily.at(-1)?.dateStr ?? '';
		const newerDaily: DailyBar[] = [];
		for (const r of rows) {
			if (r.period > latestSnapshotDaily && Number.isFinite(r.value)) {
				newerDaily.push({
					date: parseUtcDate(r.period),
					dateStr: r.period,
					open: r.value,
					high: r.value,
					low: r.value,
					close: r.value,
					isSpot: true
				});
			}
		}

		// Merge daily (snapshot OHLC + any strictly newer EIA spot days)
		const dailyByDate: Record<string, DailyBar> = {};
		for (const b of baseDaily) dailyByDate[b.dateStr] = b;
		for (const b of newerDaily) dailyByDate[b.dateStr] = b;
		brentDaily = Object.values(dailyByDate).sort((a, b) => a.dateStr.localeCompare(b.dateStr));

		// Also compute monthly averages for any month strictly newer than baseMonthly
		const latestSnapshotMonth = baseMonthly.at(-1)?.dateStr.slice(0, 7) ?? '';
		const byMonth: Record<string, number[]> = {};
		for (const r of rows) {
			const ym = r.period.slice(0, 7);
			if (ym > latestSnapshotMonth && Number.isFinite(r.value)) {
				(byMonth[ym] ??= []).push(r.value);
			}
		}

		const monthlyByDate: Record<string, MonthlyPoint> = {};
		for (const m of baseMonthly) monthlyByDate[m.dateStr] = m;
		const newMonths = Object.entries(byMonth);
		for (const [ym, vals] of newMonths) {
			const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
			const dateStr = `${ym}-01`;
			const cpi = cpiByDate[dateStr] ?? latestCpi;
			monthlyByDate[dateStr] = {
				date: parseUtcDate(dateStr),
				dateStr,
				nominal: avg,
				value: avg * (latestCpi / cpi)
			};
		}
		brentMonthly = Object.values(monthlyByDate).sort((a, b) => a.dateStr.localeCompare(b.dateStr));

		lastCheckedAt = fetchedAt;
		if (newerDaily.length > 0 || newMonths.length > 0) {
			dataSource = 'eia';
		}
		return newerDaily.length;
	}

	async function syncFromEia(manual = false) {
		if (syncing) return;
		syncing = true;
		if (manual) syncNote = null;
		try {
			const res = await fetch(EIA_URL);
			if (!res.ok) throw new Error(`EIA HTTP ${res.status}`);
			const json = (await res.json()) as {
				response?: { data?: Array<{ period: string; value: string | number | null }> };
			};
			const rows = (json.response?.data ?? [])
				.map((r) => ({ period: r.period, value: Number(r.value) }))
				.filter((r) => r.period && Number.isFinite(r.value));

			if (!rows.length) throw new Error('No EIA observations returned');

			const fetchedAt = new Date().toISOString();
			const added = applyEiaRows(rows, fetchedAt);

			try {
				localStorage.setItem(EIA_CACHE_KEY, JSON.stringify({ fetchedAt, rows }));
			} catch {
				// ignore storage quota errors
			}

			const eiaLatest = rows[0]?.period;
			syncNote =
				added > 0
					? `Added ${added} newer EIA spot day${added === 1 ? '' : 's'}`
					: eiaLatest
						? `EIA spot checked (through ${formatShortDay(eiaLatest)})`
						: 'Checked EIA';
		} catch (err) {
			if (manual) {
				syncNote = `EIA fetch failed: ${err instanceof Error ? err.message : String(err)}`;
			}
		} finally {
			syncing = false;
		}
	}

	// Map each historical event onto the closest plotted monthly point so dots sit cleanly on the curve
	const plottedEvents = $derived.by<PlottedEvent[]>(() => {
		if (!brentMonthly.length || !rawEvents.length) return [];
		const byYm: Record<string, MonthlyPoint> = {};
		for (const p of brentMonthly) byYm[p.dateStr.slice(0, 7)] = p;

		const out: PlottedEvent[] = [];
		for (const ev of rawEvents) {
			const ym = ev.date.slice(0, 7);
			let pt: MonthlyPoint | undefined = byYm[ym];
			if (!pt) {
				const target = parseUtcDate(ev.date).getTime();
				let bestDiff = Infinity;
				for (const candidate of brentMonthly) {
					const diff = Math.abs(candidate.date.getTime() - target);
					if (diff < bestDiff) {
						bestDiff = diff;
						pt = candidate;
					}
				}
				// Skip events well outside the plotted series range
				if (bestDiff > 45 * 24 * 60 * 60 * 1000) continue;
			}
			if (!pt) continue;
			out.push({
				...ev,
				plotDate: pt.date,
				value: pt.value,
				nominal: pt.nominal
			});
		}
		return out;
	});

	const selectedEventIndex = $derived(
		selectedEventId ? plottedEvents.findIndex((e) => e.id === selectedEventId) : -1
	);
	const selectedEvent = $derived(
		selectedEventIndex >= 0 ? plottedEvents[selectedEventIndex] : null
	);

	const longMaxY = $derived.by(() => {
		if (!brentMonthly.length) return 220;
		const maxVal = Math.max(...brentMonthly.map((d) => d.value));
		return Math.ceil((maxVal * 1.18) / 20) * 20;
	});

	const recent30 = $derived(brentDaily.slice(-30));

	const dailyStats = $derived.by(() => {
		if (!recent30.length) return null;
		const first = recent30[0];
		const latest = recent30[recent30.length - 1];
		const change = latest.close - first.close;
		const pct = first.close ? (change / first.close) * 100 : 0;
		return { first, latest, change, pct };
	});

	const dailyYDomain = $derived.by<[number, number]>(() => {
		if (!recent30.length) return [60, 120];
		const minLow = Math.min(...recent30.map((d) => d.low));
		const maxHigh = Math.max(...recent30.map((d) => d.high));
		const pad = Math.max(2, (maxHigh - minLow) * 0.12);
		return [Math.floor(minLow - pad), Math.ceil(maxHigh + pad)];
	});

	const dailyXTicks = $derived.by(() => {
		if (!recent30.length) return [];
		const step = 5;
		return recent30
			.filter((_, i) => i % step === 0 || i === recent30.length - 1)
			.map((d) => d.dateStr);
	});

	function toggleEvent(id: string) {
		selectedEventId = selectedEventId === id ? null : id;
	}

	function stepEvent(delta: number) {
		if (!plottedEvents.length) return;
		const nextIdx =
			selectedEventIndex < 0
				? 0
				: (selectedEventIndex + delta + plottedEvents.length) % plottedEvents.length;
		selectedEventId = plottedEvents[nextIdx].id;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!selectedEventId) return;
		if (e.key === 'Escape') {
			selectedEventId = null;
		} else if (e.key === 'ArrowRight') {
			stepEvent(1);
		} else if (e.key === 'ArrowLeft') {
			stepEvent(-1);
		}
	}

	onMount(() => {
		let cancelled = false;

		async function init() {
			try {
				const [oilData, cpiData, eventsData] = (await Promise.all([
					fetch('/data/oil/prices.json').then((r) => r.json()),
					fetch('/data/cpi.json').then((r) => r.json()),
					fetch('/data/oil/events.json').then((r) => r.json())
				])) as [
					{
						brent: Array<{ date: string; value: number | null }>;
						brentDaily?: Array<{
							date: string;
							open: number | null;
							high: number | null;
							low: number | null;
							close: number | null;
						}>;
					},
					{ cpi: Array<{ date: string; value: number | null }> },
					RawOilEvent[]
				];
				if (cancelled) return;

				const cpiList = cpiData.cpi.filter(
					(d): d is { date: string; value: number } => d.value !== null
				);
				cpiByDate = Object.fromEntries(cpiList.map((d) => [d.date, d.value]));
				latestCpi = cpiList.at(-1)?.value ?? 337.476;

				baseMonthly = oilData.brent
					.filter((d): d is { date: string; value: number } => d.value !== null)
					.map((d) => {
						const cpi = cpiByDate[d.date] ?? latestCpi;
						return {
							date: parseUtcDate(d.date),
							dateStr: d.date,
							nominal: d.value,
							value: d.value * (latestCpi / cpi)
						};
					});

				baseDaily = (oilData.brentDaily ?? [])
					.filter(
						(d): d is { date: string; open: number; high: number; low: number; close: number } =>
							d.close !== null && d.open !== null && d.high !== null && d.low !== null
					)
					.map((d) => ({
						date: parseUtcDate(d.date),
						dateStr: d.date,
						open: d.open,
						high: d.high,
						low: d.low,
						close: d.close
					}));

				brentMonthly = baseMonthly;
				brentDaily = baseDaily;
				rawEvents = eventsData;
				loading = false;

				// Check localStorage cache first; refresh from EIA in the background if stale
				let cacheFresh = false;
				try {
					const raw = localStorage.getItem(EIA_CACHE_KEY);
					if (raw) {
						const parsed = JSON.parse(raw) as CachedEia;
						if (parsed?.rows?.length && parsed.fetchedAt) {
							applyEiaRows(parsed.rows, parsed.fetchedAt);
							const age = Date.now() - new Date(parsed.fetchedAt).getTime();
							if (age < EIA_TTL_MS) cacheFresh = true;
						}
					}
				} catch {
					// ignore corrupt cache
				}

				if (!cacheFresh) {
					void syncFromEia(false);
				}
			} catch (err) {
				if (!cancelled) {
					error = `Failed to load chart data: ${err instanceof Error ? err.message : String(err)}`;
					loading = false;
				}
			}
		}

		void init();
		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="not-prose my-6">
	{#if error}
		<div class="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
	{:else if loading}
		<div class="flex h-80 items-center justify-center text-sm text-stone-400">
			Loading chart data…
		</div>
	{:else}
		<!-- Status & browser-direct EIA sync line -->
		<div
			class="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-stone-100 pb-2.5 font-mono text-xs text-stone-500"
		>
			<div class="flex flex-wrap items-baseline gap-x-2">
				<span class={dataSource === 'eia' ? 'font-medium text-emerald-700' : 'text-stone-600'}>
					{dataSource === 'eia' ? 'EIA synced' : 'Snapshot'}
				</span>
				{#if dailyStats}
					<span>through {formatLongDay(dailyStats.latest.dateStr)}</span>
				{/if}
				{#if syncing}
					<span class="text-stone-400">· checking EIA…</span>
				{:else if syncNote}
					<span class="text-stone-400">· {syncNote}</span>
				{:else if lastCheckedAt}
					<span class="text-stone-400">· checked {formatCheckedTime(lastCheckedAt)}</span>
				{/if}
			</div>

			<button
				type="button"
				onclick={() => syncFromEia(true)}
				disabled={syncing}
				title="Fetch latest Brent spot prices directly from EIA in your browser"
				class="text-stone-600 underline decoration-stone-300 underline-offset-2 transition-colors hover:text-blue-700 hover:decoration-blue-700 disabled:cursor-wait disabled:opacity-50"
			>
				{syncing ? 'checking…' : '↻ refresh'}
			</button>
		</div>

		<!-- Chart 1: Long-term inflation-adjusted Brent crude -->
		<div class="mb-0.5 text-base font-semibold text-stone-900">
			Brent crude — inflation adjusted (2026 USD per barrel)
		</div>
		<div class="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
			<span>
				Monthly average, {brentMonthly[0]?.date.getUTCFullYear()}–{brentMonthly
					.at(-1)
					?.date.getUTCFullYear()}. Adjusted using US CPI.
			</span>
			<span class="inline-flex items-center gap-3 text-[11px] text-stone-600">
				<span class="inline-flex items-center gap-1.5">
					<span class="inline-block h-2 w-2 rounded-full bg-rose-600"></span>
					Major shock
				</span>
				<span class="inline-flex items-center gap-1.5">
					<span class="inline-block h-2 w-2 rounded-full border-[1.5px] border-amber-600 bg-white"></span>
					Other event
				</span>
			</span>
		</div>

		<div class="relative h-[300px] w-full min-w-0 overflow-x-clip select-none">
			<AreaChart
				data={brentMonthly}
				x="date"
				y="value"
				series={[
					{
						key: 'brent',
						label: 'Brent (2026 USD)',
						value: 'value',
						color: '#1e40af'
					}
				]}
				seriesLayout="overlap"
				yDomain={[0, longMaxY]}
				padding={defaultChartPadding({ left: 46, right: 20, top: 20, bottom: 24 })}
				props={{
					area: {
						fillOpacity: 0.1,
						line: { strokeWidth: 1.75 }
					},
					grid: { y: true, x: false, class: 'stroke-stone-200/80' },
					xAxis: {
						format: (d: Date) => String(d.getUTCFullYear()),
						tickLength: 4
					},
					yAxis: {
						format: (v: number) => `$${v}`,
						ticks: 5
					}
				}}
			>
				{#snippet aboveContext({ context })}
					<Html pointerEvents={false} zIndex={10}>
						<!-- Click backdrop inside chart when a card is open -->
						{#if selectedEvent}
							<button
								type="button"
								aria-label="Close event details"
								onclick={() => (selectedEventId = null)}
								class="pointer-events-auto absolute inset-0 cursor-default bg-transparent"
							></button>
						{/if}

						<!-- Interactive event dots + primary pill labels -->
						{#each plottedEvents as ev (ev.id)}
							{const px = $derived(Number(context.xScale(ev.plotDate)))}
							{const py = $derived(Number(context.yScale(ev.value)))}
							{const isSelected = $derived(selectedEventId === ev.id)}
							{const isPrimary = $derived(ev.tier === 'primary')}
							{#if Number.isFinite(px) && Number.isFinite(py)}
								<!-- Primary always-visible compact label pill (clamped so it never clips) -->
								{#if isPrimary}
									{const isNarrow = $derived(context.width < 480)}
									{const rawLx = $derived(px + (ev.labelOffset?.x ?? 0))}
									{const clampedLx = $derived(Math.max(38, Math.min(context.width - 38, rawLx)))}
									{const ly = $derived(
										Math.max(
											10,
											Math.min(
												context.height - 16,
												py + (ev.labelOffset?.y ?? -24) + (isNarrow && ev.id === 'ukraine-war' ? -10 : 0)
											)
										)
									)}
									<!-- Subtle vertical connector line -->
									<div
										class="pointer-events-none absolute w-px bg-stone-300/90"
										style:left="{px}px"
										style:top="{Math.min(py, ly + 10)}px"
										style:height="{Math.max(4, Math.abs(py - (ly + 10)))}px"
									></div>
									<button
										type="button"
										onclick={(e) => {
											e.stopPropagation();
											toggleEvent(ev.id);
										}}
										style:left="{clampedLx}px"
										style:top="{ly}px"
										class="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium shadow-2xs transition-colors duration-150 {isSelected
											? 'z-20 border-rose-500 bg-rose-600 text-white shadow-sm'
											: 'z-10 border-stone-200/90 bg-white/95 text-stone-700 hover:border-rose-300 hover:text-rose-700'}"
									>
										{ev.shortLabel}
									</button>
								{/if}

								<!-- Event dot sitting directly on the curve -->
								<button
									type="button"
									aria-label="{ev.label} ({formatMonthYear(ev.plotDate)})"
									title="{ev.shortLabel} — click for details"
									onclick={(e) => {
										e.stopPropagation();
										toggleEvent(ev.id);
									}}
									style:left="{px}px"
									style:top="{py}px"
									class="pointer-events-auto group absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-2 focus:outline-none {isSelected
										? 'z-30'
										: 'z-20'}"
								>
									<span
										class="block rounded-full transition-transform duration-150 {isPrimary
											? isSelected
												? 'h-3.5 w-3.5 scale-110 bg-rose-600 ring-4 ring-rose-200'
												: 'h-2.5 w-2.5 bg-rose-600 ring-2 ring-white group-hover:scale-125 group-hover:ring-rose-200'
											: isSelected
												? 'h-3 w-3 scale-110 border-2 border-amber-700 bg-amber-500 ring-4 ring-amber-200'
												: 'h-2.5 w-2.5 border-2 border-amber-600 bg-white shadow-2xs group-hover:scale-125 group-hover:bg-amber-100'}"
									></span>
								</button>
							{/if}
						{/each}

						<!-- Animated click-to-open event callout card -->
						{#if selectedEvent}
							{const sx = $derived(Number(context.xScale(selectedEvent.plotDate)))}
							{const sy = $derived(Number(context.yScale(selectedEvent.value)))}
							{const cardW = $derived(Math.min(272, Math.max(210, context.width - 16)))}
							{const cardLeft = $derived(
								Math.max(
									8,
									Math.min(
										context.width - cardW - 8,
										sx > context.width * 0.55 ? sx - cardW - 14 : sx + 14
									)
								)
							)}
							{const placeAbove = $derived(sy > context.height * 0.52)}
							{const cardTop = $derived(
								placeAbove
									? Math.max(6, sy - 138)
									: Math.min(Math.max(6, context.height - 140), sy + 14)
							)}
							{#key selectedEvent.id}
								<div
									role="dialog"
									aria-label={selectedEvent.label}
									in:fly={{ y: placeAbove ? 8 : -8, duration: 180 }}
									out:fade={{ duration: 110 }}
									style:left="{cardLeft}px"
									style:top="{cardTop}px"
									style:width="{cardW}px"
									class="pointer-events-auto absolute z-40 rounded-lg border border-stone-200 bg-white/98 p-3 text-left shadow-lg backdrop-blur-xs"
								>
									<div class="mb-1 flex items-center justify-between gap-2">
										<div class="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
											<span
												class="inline-block h-2 w-2 rounded-full {selectedEvent.tier === 'primary'
													? 'bg-rose-600'
													: 'bg-amber-500'}"
											></span>
											<span>{formatMonthYear(selectedEvent.plotDate)}</span>
											<span class="text-stone-300">·</span>
											<span class="font-mono text-stone-700"
												>${selectedEvent.value.toFixed(0)}</span
											>
											{#if Math.abs(selectedEvent.value - selectedEvent.nominal) > 3}
												<span class="text-stone-400"
													>(${selectedEvent.nominal.toFixed(0)} nom.)</span
												>
											{/if}
										</div>
										<button
											type="button"
											onclick={() => (selectedEventId = null)}
											aria-label="Close"
											class="rounded px-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
										>
											×
										</button>
									</div>

									<div class="text-xs font-semibold text-stone-900">
										{selectedEvent.label}
									</div>
									<p class="mt-1 text-xs leading-relaxed text-stone-600">
										{selectedEvent.detail}
									</p>

									<div class="mt-2.5 flex items-center justify-between gap-2 border-t border-stone-100 pt-2 text-[11px]">
										{#if selectedEvent.href}
											<a
												href={selectedEvent.href}
												class="font-medium text-blue-700 hover:underline"
											>
												{selectedEvent.hrefLabel ?? 'Related post'} →
											</a>
										{:else}
											<span class="text-stone-400">
												{selectedEventIndex + 1} / {plottedEvents.length}
											</span>
										{/if}
										<div class="flex items-center gap-1">
											<button
												type="button"
												onclick={() => stepEvent(-1)}
												aria-label="Previous event"
												class="rounded border border-stone-200 px-1.5 py-0.5 text-stone-600 hover:bg-stone-50"
											>
												←
											</button>
											<button
												type="button"
												onclick={() => stepEvent(1)}
												aria-label="Next event"
												class="rounded border border-stone-200 px-1.5 py-0.5 text-stone-600 hover:bg-stone-50"
											>
												→
											</button>
										</div>
									</div>
								</div>
							{/key}
						{/if}
					</Html>
				{/snippet}

				{#snippet tooltip()}
					{#if !selectedEvent}
						<Tooltip.Root variant="none">
							{#snippet children({ data })}
								{#if data}
									<div
										class="rounded-md border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md backdrop-blur-xs"
									>
										<div class="font-medium text-stone-800">
											{formatMonthYear(data.date)}
										</div>
										<div class="mt-0.5 flex items-baseline gap-2 font-mono">
											<span class="font-semibold text-blue-800">
												${data.value.toFixed(2)}
											</span>
											<span class="text-[11px] text-stone-400">
												2026 USD
											</span>
										</div>
										{#if Math.abs(data.value - data.nominal) > 1}
											<div class="font-mono text-[11px] text-stone-500">
												${data.nominal.toFixed(2)} nominal
											</div>
										{/if}
									</div>
								{/if}
							{/snippet}
						</Tooltip.Root>
					{/if}
				{/snippet}
			</AreaChart>
		</div>

		<!-- Chart 2: Latest 30 trading days (candlesticks + EIA spot extension) -->
		{#if recent30.length > 0 && dailyStats}
			{const changeStr = $derived(
				dailyStats.change >= 0
					? `+$${dailyStats.change.toFixed(2)} (+${dailyStats.pct.toFixed(1)}%)`
					: `-$${Math.abs(dailyStats.change).toFixed(2)} (${dailyStats.pct.toFixed(1)}%)`
			)}
			<div class="mt-7 mb-0.5 text-base font-semibold text-stone-900">
				Latest 30 trading days — ${dailyStats.latest.close.toFixed(2)}
			</div>
			<div class="mb-3 text-xs text-stone-600">
				{formatShortDay(dailyStats.first.dateStr)} to {formatLongDay(dailyStats.latest.dateStr)}.
				<span class={dailyStats.change >= 0 ? 'font-medium text-emerald-700' : 'font-medium text-rose-700'}>
					{changeStr}
				</span>
			</div>

			<div class="h-[220px] w-full min-w-0">
				<Chart
					data={recent30}
					x="dateStr"
					y="close"
					bandPadding={0.35}
					yDomain={dailyYDomain}
					padding={defaultChartPadding({ left: 46, right: 16, top: 12, bottom: 26 })}
					tooltipContext={{ mode: 'band' }}
				>
					{#snippet children({ context })}
						<Svg>
							<Grid y class="stroke-stone-200/80" />
							<Axis placement="left" format={(v: number) => `$${v}`} ticks={5} />
							<Axis
								placement="bottom"
								ticks={dailyXTicks}
								format={(v: string) => formatShortDay(v)}
							/>
							<Highlight area={{ class: 'fill-stone-200/40' }} />

							{#each recent30 as bar (bar.dateStr)}
								{const bandX = $derived(Number(context.xScale(bar.dateStr)))}
								{const bw = $derived(
									typeof context.xScale.bandwidth === 'function'
										? context.xScale.bandwidth()
										: 8
								)}
								{const cx = $derived(bandX + bw / 2)}
								{const yHigh = $derived(Number(context.yScale(bar.high)))}
								{const yLow = $derived(Number(context.yScale(bar.low)))}
								{const yOpen = $derived(Number(context.yScale(bar.open)))}
								{const yClose = $derived(Number(context.yScale(bar.close)))}
								{const up = $derived(bar.close >= bar.open)}
								{#if Number.isFinite(cx) && Number.isFinite(yClose)}
									{#if bar.isSpot}
										<circle cx={cx} cy={yClose} r={4} class="fill-blue-600 stroke-white" stroke-width={1.5} />
									{:else}
										<line
											x1={cx}
											x2={cx}
											y1={yHigh}
											y2={yLow}
											stroke="#a8a29e"
											stroke-width={1.25}
										/>
										<rect
											x={cx - Math.max(2.5, Math.min(6, bw * 0.42))}
											y={Math.min(yOpen, yClose)}
											width={Math.max(5, Math.min(12, bw * 0.84))}
											height={Math.max(2, Math.abs(yClose - yOpen))}
											rx={1}
											fill={up ? '#16a34a' : '#dc2626'}
										/>
									{/if}
								{/if}
							{/each}
						</Svg>

						<Tooltip.Root variant="none">
							{#snippet children({ data })}
								{#if data}
									<div
										class="rounded-md border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md backdrop-blur-xs"
									>
										<div class="font-medium text-stone-800">
											{formatLongDay(data.dateStr)}
										</div>
										{#if data.isSpot}
											<div class="mt-0.5 font-mono text-blue-700">
												EIA Spot: ${data.close.toFixed(2)}
											</div>
										{:else}
											<div class="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono text-[11px] text-stone-600">
												<span>O ${data.open.toFixed(2)}</span>
												<span>H ${data.high.toFixed(2)}</span>
												<span>L ${data.low.toFixed(2)}</span>
												<span
													class="font-semibold {data.close >= data.open
														? 'text-emerald-700'
														: 'text-rose-700'}"
												>
													C ${data.close.toFixed(2)}
												</span>
											</div>
										{/if}
									</div>
								{/if}
							{/snippet}
						</Tooltip.Root>
					{/snippet}
				</Chart>
			</div>
		{/if}

		<div class="mt-5 text-xs leading-relaxed text-stone-600">
			Sources: monthly Brent &amp; US CPI via FRED, recent daily futures via Yahoo Finance snapshot,
			auto-checked directly in your browser against
			<a
				href="https://www.eia.gov/opendata/"
				target="_blank"
				rel="noopener noreferrer"
				class="text-blue-700 underline decoration-blue-700/35 underline-offset-2 hover:text-blue-800"
			>
				US EIA Open Data
			</a>
			(cached 6h in localStorage).
		</div>
	{/if}
</div>
