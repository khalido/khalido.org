<script lang="ts">
	import { onMount } from 'svelte';

	interface MonthlyPoint {
		date: Date;
		value: number;
	}

	interface DailyBar {
		date: Date;
		dateStr: string;
		open: number;
		high: number;
		low: number;
		close: number;
	}

	interface CachedLive {
		fetchedAt: string;
		brentDaily: Array<{ date: string; open: number | null; high: number | null; low: number | null; close: number | null }>;
	}

	const LIVE_CACHE_KEY = 'khalido:oil-live:v1';

	let container = $state<HTMLDivElement | null>(null);
	let width = $state(760);
	let loading = $state(true);
	let refreshing = $state(false);
	let error = $state<string | null>(null);
	let refreshNote = $state<string | null>(null);
	let dataSource = $state<'snapshot' | 'live'>('snapshot');
	let updatedAt = $state<string>('');

	// Mutable refs kept outside reactivity for re-render
	let plotMod: typeof import('@observablehq/plot') | null = null;
	let brentMonthly: MonthlyPoint[] = [];
	let brentDaily: DailyBar[] = [];
	let eventList: Array<{ date: string; y: number; label: string; anchor?: 'top' | 'bottom' }> = [];
	let disposed = false;

	function toDailyBars(
		rows: Array<{ date: string; open: number | null; high: number | null; low: number | null; close: number | null }>
	): DailyBar[] {
		return rows
			.filter((d): d is { date: string; open: number; high: number; low: number; close: number } =>
				d.close !== null && d.open !== null && d.high !== null && d.low !== null
			)
			.map((d) => ({
				date: new Date(d.date),
				dateStr: d.date,
				open: d.open,
				high: d.high,
				low: d.low,
				close: d.close
			}));
	}

	function mergeDaily(base: DailyBar[], incoming: DailyBar[]): DailyBar[] {
		const byDate = new Map<string, DailyBar>();
		for (const b of base) byDate.set(b.dateStr, b);
		for (const b of incoming) byDate.set(b.dateStr, b);
		return [...byDate.values()].sort((a, b) => a.dateStr.localeCompare(b.dateStr));
	}

	function render() {
		if (!container || !plotMod || disposed) return;
		const Plot = plotMod;
		container.replaceChildren();

		const annotations = eventList.map((e) =>
			Plot.tip([e.label], {
				x: new Date(e.date),
				y: e.y,
				dy: e.anchor === 'bottom' ? -3 : 3,
				anchor: e.anchor
			})
		);

		const longLabel = document.createElement('div');
		longLabel.className = 'text-base font-semibold text-stone-800 mb-1';
		longLabel.textContent = 'Brent crude — inflation adjusted (2026 USD per barrel)';
		container.appendChild(longLabel);

		const longDesc = document.createElement('div');
		longDesc.className = 'text-xs text-stone-400 mb-2';
		longDesc.textContent = `Monthly average, ${brentMonthly[0]?.date.getFullYear()}–${brentMonthly.at(-1)?.date.getFullYear()}. Adjusted using US CPI.`;
		container.appendChild(longDesc);

		container.appendChild(
			Plot.plot({
				width,
				height: 320,
				style: { fontSize: '12px', background: 'transparent', overflow: 'visible' },
				x: { label: null },
				y: { label: '$', grid: true },
				marks: [
					Plot.ruleY([0]),
					Plot.areaY(brentMonthly, {
						x: 'date',
						y: 'value',
						fill: '#1e40af',
						fillOpacity: 0.08
					}),
					Plot.lineY(brentMonthly, {
						x: 'date',
						y: 'value',
						stroke: '#1e40af',
						strokeWidth: 1.5,
						tip: true
					}),
					...annotations
				]
			})
		);

		const recent30 = brentDaily.slice(-30);
		if (recent30.length > 0) {
			const latest = recent30.at(-1)!;
			const first = recent30[0];
			const change = latest.close - first.close;
			const changePct = ((change / first.close) * 100).toFixed(1);
			const changeStr =
				change >= 0
					? `+$${change.toFixed(2)} (+${changePct}%)`
					: `-$${Math.abs(change).toFixed(2)} (${changePct}%)`;

			const recentLabel = document.createElement('div');
			recentLabel.className = 'text-base font-semibold text-stone-800 mt-8 mb-1';
			recentLabel.textContent = `Latest 30 trading days — $${latest.close.toFixed(2)}`;
			container.appendChild(recentLabel);

			const recentDesc = document.createElement('div');
			recentDesc.className = 'text-xs text-stone-400 mb-2';
			recentDesc.textContent = `${first.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} to ${latest.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. ${changeStr}`;
			container.appendChild(recentDesc);

			const tickStep = width < 480 ? 7 : 5;
			const xTicks = recent30
				.filter((_, i) => i % tickStep === 0 || i === recent30.length - 1)
				.map((d) => d.date);

			container.appendChild(
				Plot.plot({
					width,
					height: 200,
					style: { fontSize: '12px', background: 'transparent', overflow: 'visible' },
					x: {
						label: null,
						type: 'band',
						ticks: xTicks,
						tickFormat: (d: Date) =>
							d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
					},
					y: { label: '$', grid: true },
					marks: [
						Plot.ruleX(recent30, {
							x: 'date',
							y1: 'low',
							y2: 'high',
							stroke: '#9ca3af',
							strokeWidth: 1
						}),
						Plot.ruleX(recent30, {
							x: 'date',
							y1: 'open',
							y2: 'close',
							stroke: (d: DailyBar) => (d.close >= d.open ? '#22c55e' : '#ef4444'),
							strokeWidth: Math.max(2, Math.min(8, Math.floor((width / recent30.length) * 0.6)))
						})
					]
				})
			);
		}
	}

	async function refreshLive() {
		refreshing = true;
		refreshNote = null;
		try {
			const res = await fetch('/api/oil-latest');
			const json = (await res.json()) as {
				ok: boolean;
				fetchedAt?: string;
				brentDaily?: CachedLive['brentDaily'];
				error?: string;
			};
			if (!res.ok || !json.ok || !json.brentDaily?.length) {
				throw new Error(json.error || `HTTP ${res.status}`);
			}
			const incoming = toDailyBars(json.brentDaily);
			brentDaily = mergeDaily(brentDaily, incoming);
			updatedAt = json.fetchedAt ?? new Date().toISOString();
			dataSource = 'live';
			try {
				localStorage.setItem(
					LIVE_CACHE_KEY,
					JSON.stringify({ fetchedAt: updatedAt, brentDaily: json.brentDaily })
				);
			} catch {
				// ignore storage quota errors
			}
			render();
			refreshNote = `Synced ${incoming.length} daily bars`;
		} catch (err) {
			refreshNote = `Refresh failed: ${err instanceof Error ? err.message : String(err)}`;
		} finally {
			refreshing = false;
		}
	}

	onMount(() => {
		disposed = false;
		let observer: ResizeObserver | null = null;

		async function init() {
			try {
				plotMod = await import('@observablehq/plot');

				const [pricesRes, eventsRes, cpiRes] = await Promise.all([
					fetch('/data/oil/prices.json'),
					fetch('/data/oil/events.json'),
					fetch('/data/cpi.json')
				]);

				if (!pricesRes.ok || !eventsRes.ok || !cpiRes.ok) {
					error = 'Failed to load /data/oil/*.json';
					loading = false;
					return;
				}

				const prices = (await pricesRes.json()) as {
					fetchedAt: string;
					brent: Array<{ date: string; value: number | null }>;
					brentDaily?: CachedLive['brentDaily'];
				};
				eventList = (await eventsRes.json()) as typeof eventList;
				const cpiData = (await cpiRes.json()) as {
					latestCpiValue: number;
					cpi: Array<{ date: string; value: number | null }>;
				};

				if (disposed) return;

				const cpiMap = new Map<string, number>();
				for (const d of cpiData.cpi) {
					if (d.value !== null) cpiMap.set(d.date.slice(0, 7), d.value);
				}
				const latestCpi = cpiData.latestCpiValue;

				brentMonthly = prices.brent
					.filter((d): d is { date: string; value: number } => d.value !== null)
					.map((d) => {
						const cpi = cpiMap.get(d.date.slice(0, 7));
						return {
							date: new Date(d.date),
							value: cpi ? d.value * (latestCpi / cpi) : d.value
						};
					});

				brentDaily = toDailyBars(prices.brentDaily ?? []);
				updatedAt = prices.fetchedAt;
				dataSource = 'snapshot';

				// Merge any fresher browser-cached live bars if newer than the static snapshot
				try {
					const rawCached = localStorage.getItem(LIVE_CACHE_KEY);
					if (rawCached) {
						const parsed = JSON.parse(rawCached) as CachedLive;
						if (parsed.fetchedAt > prices.fetchedAt && parsed.brentDaily?.length) {
							brentDaily = mergeDaily(brentDaily, toDailyBars(parsed.brentDaily));
							updatedAt = parsed.fetchedAt;
							dataSource = 'live';
						}
					}
				} catch {
					// ignore corrupt cache
				}

				if (container) {
					width = container.clientWidth || width;
					observer = new ResizeObserver((entries) => {
						for (const entry of entries) {
							if (entry.contentRect.width > 0) {
								width = entry.contentRect.width;
								render();
							}
						}
					});
					observer.observe(container);
				}

				loading = false;
				render();
			} catch (err) {
				if (!disposed) {
					error = err instanceof Error ? err.message : String(err);
					loading = false;
				}
			}
		}

		void init();

		return () => {
			disposed = true;
			observer?.disconnect();
		};
	});

	const formattedUpdated = $derived.by(() => {
		if (!updatedAt) return '';
		const d = new Date(updatedAt);
		if (Number.isNaN(d.getTime())) return updatedAt;
		return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
	});
</script>

<div class="my-5">
	{#if !loading && !error}
		<div class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs text-stone-500">
			<div class="flex flex-wrap items-center gap-2">
				<span
					class="rounded px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase {dataSource === 'live'
						? 'bg-emerald-100 text-emerald-800'
						: 'bg-stone-200/80 text-stone-600'}"
				>
					{dataSource}
				</span>
				<span>Updated {formattedUpdated}</span>
				{#if refreshNote}
					<span class="text-stone-400">· {refreshNote}</span>
				{/if}
			</div>
			<button
				type="button"
				onclick={refreshLive}
				disabled={refreshing}
				class="rounded border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition-colors hover:border-stone-400 hover:text-stone-900 disabled:opacity-50"
			>
				{refreshing ? 'Refreshing…' : '↻ Refresh live'}
			</button>
		</div>
	{/if}

	{#if loading}
		<div class="flex h-[540px] items-center justify-center rounded-lg bg-stone-50 text-sm text-stone-500">
			Loading oil price data…
		</div>
	{:else if error}
		<div class="flex h-[540px] items-center justify-center rounded-lg bg-red-50 text-sm text-red-600">
			{error}
		</div>
	{/if}
	<div bind:this={container} class="w-full" class:hidden={loading || Boolean(error)}></div>

	{#if !loading && !error}
		<p class="mt-4 text-[11px] leading-relaxed text-stone-400">
			Sources:
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a href="https://fred.stlouisfed.org/series/DCOILBRENTEU" class="underline" target="_blank" rel="noopener noreferrer">FRED/DCOILBRENTEU</a> (monthly),
			<a href="https://finance.yahoo.com/quote/BZ=F" class="underline" target="_blank" rel="noopener noreferrer">Yahoo Finance/BZ=F</a> (daily via live refresh),
			<a href="https://fred.stlouisfed.org/series/CPIAUCSL" class="underline" target="_blank" rel="noopener noreferrer">FRED/CPIAUCSL</a> (CPI).
			<!-- eslint-enable -->
		</p>
	{/if}
</div>
