<script lang="ts">
	import { onMount } from 'svelte';
	import { AreaChart, BarChart, LineChart, Tooltip, defaultChartPadding } from 'layerchart';

	type Row = Record<string, unknown>;

	let {
		src = '',
		path = '',
		data: inlineData = [],
		x = 'date',
		y = 'value',
		type = 'area',
		title = '',
		subtitle = '',
		color = '#1e40af',
		height = 280,
		yPrefix = '',
		ySuffix = '',
		limit = 0
	}: {
		src?: string;
		path?: string;
		data?: Row[];
		x?: string;
		y?: string;
		type?: 'area' | 'line' | 'bar';
		title?: string;
		subtitle?: string;
		color?: string;
		height?: number;
		yPrefix?: string;
		ySuffix?: string;
		limit?: number;
	} = $props();

	interface Point {
		xVal: Date | string | number;
		xLabel: string;
		yVal: number;
	}

	let rows = $state<Row[]>([]);
	let loading = $state(false);
	let error = $state<string | null>(null);

	const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}/;

	function parseUtcDate(s: string): Date {
		const [yr, mo, dy] = s.slice(0, 10).split('-').map(Number);
		return new Date(Date.UTC(yr, (mo || 1) - 1, dy || 1));
	}

	function resolvePath(obj: unknown, dotPath: string): unknown {
		if (!dotPath) return obj;
		let cur: unknown = obj;
		for (const key of dotPath.split('.')) {
			if (cur && typeof cur === 'object' && key in (cur as Record<string, unknown>)) {
				cur = (cur as Record<string, unknown>)[key];
			} else {
				return undefined;
			}
		}
		return cur;
	}

	onMount(() => {
		let cancelled = false;
		if (!src) {
			rows = Array.isArray(inlineData) ? inlineData : [];
			return;
		}
		loading = true;
		error = null;

		async function load() {
			try {
				const res = await fetch(src);
				if (!res.ok) throw new Error(`HTTP ${res.status} loading ${src}`);
				let parsed: unknown;
				if (src.toLowerCase().endsWith('.csv')) {
					const { csvParse, autoType } = await import('d3-dsv');
					parsed = csvParse(await res.text(), autoType);
				} else {
					parsed = resolvePath(await res.json(), path);
				}
				if (cancelled) return;
				if (!Array.isArray(parsed)) {
					throw new Error(path ? `No array found at path "${path}"` : 'Expected an array of rows');
				}
				rows = parsed as Row[];
			} catch (err) {
				if (!cancelled) {
					error = err instanceof Error ? err.message : String(err);
				}
			} finally {
				if (!cancelled) loading = false;
			}
		}

		void load();
		return () => {
			cancelled = true;
		};
	});

	const effectiveRows = $derived(src ? rows : Array.isArray(inlineData) ? inlineData : []);

	const isDateSeries = $derived.by(() => {
		if (type === 'bar' || !effectiveRows.length) return false;
		const sample = effectiveRows[0]?.[x];
		return sample instanceof Date || (typeof sample === 'string' && ISO_DATE_RE.test(sample));
	});

	const points = $derived.by<Point[]>(() => {
		const sliced = limit > 0 ? effectiveRows.slice(-limit) : effectiveRows;
		const out: Point[] = [];
		for (const row of sliced) {
			const rawX = row[x];
			const rawY = Number(row[y]);
			if (rawX === null || rawX === undefined || !Number.isFinite(rawY)) continue;
			if (isDateSeries) {
				const d = rawX instanceof Date ? rawX : parseUtcDate(String(rawX));
				if (Number.isNaN(d.getTime())) continue;
				out.push({
					xVal: d,
					xLabel: d.toLocaleDateString('en-US', {
						month: 'short',
						day: 'numeric',
						year: 'numeric',
						timeZone: 'UTC'
					}),
					yVal: rawY
				});
			} else {
				const label = String(rawX);
				out.push({ xVal: label, xLabel: label, yVal: rawY });
			}
		}
		return out;
	});

	function formatY(v: number): string {
		const num = Number.isInteger(v) ? v.toLocaleString('en-US') : v.toFixed(1);
		return `${yPrefix}${num}${ySuffix}`;
	}

	function formatXAxis(v: unknown): string {
		if (v instanceof Date) {
			return points.length > 36
				? String(v.getUTCFullYear())
				: v.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
		}
		return String(v ?? '');
	}
</script>

<div class="not-prose my-5 rounded-lg border border-stone-200/90 bg-white p-4">
	{#if title}
		<div class="text-sm font-semibold text-stone-800">{title}</div>
	{/if}
	{#if subtitle}
		<div class="mt-0.5 text-xs text-stone-400">{subtitle}</div>
	{/if}

	{#if error}
		<div class="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
			{error}
		</div>
	{:else if loading}
		<div
			class="mt-3 flex items-center justify-center text-xs text-stone-400"
			style:height="{height}px"
		>
			Loading chart…
		</div>
	{:else if points.length === 0}
		<div
			class="mt-3 flex items-center justify-center text-xs text-stone-400"
			style:height="{height}px"
		>
			No chart data
		</div>
	{:else}
		<div class="mt-3 w-full min-w-0" style:height="{height}px">
			{#if type === 'bar'}
				<BarChart
					data={points}
					x="xVal"
					y="yVal"
					series={[{ key: 'val', label: title || y, value: 'yVal', color }]}
					seriesLayout="overlap"
					padding={defaultChartPadding({ left: 52, right: 16, top: 12, bottom: 26 })}
					props={{
						grid: { y: true, x: false, class: 'stroke-stone-200/80' },
						yAxis: { format: formatY, ticks: 5 }
					}}
				>
					{#snippet tooltip()}
						<Tooltip.Root variant="none">
							{#snippet children({ data })}
								{#if data}
									<div class="rounded-md border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
										<div class="font-medium text-stone-800">{data.xLabel}</div>
										<div class="mt-0.5 font-mono font-semibold text-stone-900">
											{yPrefix}{Number(data.yVal).toFixed(2)}{ySuffix}
										</div>
									</div>
								{/if}
							{/snippet}
						</Tooltip.Root>
					{/snippet}
				</BarChart>
			{:else if type === 'line'}
				<LineChart
					data={points}
					x="xVal"
					y="yVal"
					series={[{ key: 'val', label: title || y, value: 'yVal', color }]}
					padding={defaultChartPadding({ left: 52, right: 16, top: 12, bottom: 26 })}
					props={{
						spline: { strokeWidth: 1.75 },
						grid: { y: true, x: false, class: 'stroke-stone-200/80' },
						xAxis: { format: formatXAxis, tickLength: 4 },
						yAxis: { format: formatY, ticks: 5 }
					}}
				>
					{#snippet tooltip()}
						<Tooltip.Root variant="none">
							{#snippet children({ data })}
								{#if data}
									<div class="rounded-md border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
										<div class="font-medium text-stone-800">{data.xLabel}</div>
										<div class="mt-0.5 font-mono font-semibold text-stone-900">
											{yPrefix}{Number(data.yVal).toFixed(2)}{ySuffix}
										</div>
									</div>
								{/if}
							{/snippet}
						</Tooltip.Root>
					{/snippet}
				</LineChart>
			{:else}
				<AreaChart
					data={points}
					x="xVal"
					y="yVal"
					series={[{ key: 'val', label: title || y, value: 'yVal', color }]}
					seriesLayout="overlap"
					padding={defaultChartPadding({ left: 52, right: 16, top: 12, bottom: 26 })}
					props={{
						area: { fillOpacity: 0.12, line: { strokeWidth: 1.75 } },
						grid: { y: true, x: false, class: 'stroke-stone-200/80' },
						xAxis: { format: formatXAxis, tickLength: 4 },
						yAxis: { format: formatY, ticks: 5 }
					}}
				>
					{#snippet tooltip()}
						<Tooltip.Root variant="none">
							{#snippet children({ data })}
								{#if data}
									<div class="rounded-md border border-stone-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-md">
										<div class="font-medium text-stone-800">{data.xLabel}</div>
										<div class="mt-0.5 font-mono font-semibold text-stone-900">
											{yPrefix}{Number(data.yVal).toFixed(2)}{ySuffix}
										</div>
									</div>
								{/if}
							{/snippet}
						</Tooltip.Root>
					{/snippet}
				</AreaChart>
			{/if}
		</div>
	{/if}
</div>
