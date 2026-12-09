<script lang="ts">
	import { onMount } from 'svelte';

	interface MonthlyPoint {
		date: Date;
		value: number;
	}

	interface DailyBar {
		date: Date;
		open: number;
		high: number;
		low: number;
		close: number;
	}

	let container = $state<HTMLDivElement | null>(null);
	let width = $state(760);
	let loading = $state(true);
	let error = $state<string | null>(null);

	onMount(() => {
		let disposed = false;
		let observer: ResizeObserver | null = null;

		async function init() {
			try {
				const Plot = await import('@observablehq/plot');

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
					brentDaily?: Array<{
						date: string;
						open: number;
						high: number;
						low: number;
						close: number | null;
					}>;
				};
				const events = (await eventsRes.json()) as Array<{
					date: string;
					y: number;
					label: string;
					anchor?: 'top' | 'bottom';
				}>;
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

				const brentMonthly: MonthlyPoint[] = prices.brent
					.filter((d): d is { date: string; value: number } => d.value !== null)
					.map((d) => {
						const cpi = cpiMap.get(d.date.slice(0, 7));
						return {
							date: new Date(d.date),
							value: cpi ? d.value * (latestCpi / cpi) : d.value
						};
					});

				// Take the last 30 trading days from the dataset rather than Date.now() - 30d
				const brentDaily: DailyBar[] = (prices.brentDaily ?? [])
					.filter((d): d is DailyBar & { date: string } => d.close !== null)
					.slice(-30)
					.map((d) => ({
						date: new Date(d.date),
						open: d.open,
						high: d.high,
						low: d.low,
						close: d.close
					}));

				const annotations = events.map((e) =>
					Plot.tip([e.label], {
						x: new Date(e.date),
						y: e.y,
						dy: e.anchor === 'bottom' ? -3 : 3,
						anchor: e.anchor
					})
				);

				function render() {
					if (!container || disposed) return;
					container.replaceChildren();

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

					if (brentDaily.length > 0) {
						const latest = brentDaily.at(-1)!;
						const first = brentDaily[0];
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
						recentDesc.textContent = `${first.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} to ${latest.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. ${changeStr}`;
						container.appendChild(recentDesc);

						container.appendChild(
							Plot.plot({
								width,
								height: 200,
								style: { fontSize: '12px', background: 'transparent', overflow: 'visible' },
								x: {
									label: null,
									type: 'band',
									tickFormat: (d: Date) =>
										d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
								},
								y: { label: '$', grid: true },
								marks: [
									Plot.ruleX(brentDaily, {
										x: 'date',
										y1: 'low',
										y2: 'high',
										stroke: '#9ca3af',
										strokeWidth: 1
									}),
									Plot.ruleX(brentDaily, {
										x: 'date',
										y1: 'open',
										y2: 'close',
										stroke: (d: DailyBar) => (d.close >= d.open ? '#22c55e' : '#ef4444'),
										strokeWidth: Math.max(2, Math.min(8, Math.floor((width / brentDaily.length) * 0.6)))
									})
								]
							})
						);
					}

					const sources = document.createElement('div');
					sources.className = 'text-[11px] text-stone-400 mt-4';
					sources.textContent = `Sources: FRED/DCOILBRENTEU, Yahoo Finance/BZ=F, FRED/CPIAUCSL. Snapshot ${new Date(prices.fetchedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}.`;
					container.appendChild(sources);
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
</script>

<div class="my-6">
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
</div>
