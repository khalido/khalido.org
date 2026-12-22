<script lang="ts">
	import { BarChart, Tooltip } from 'layerchart';
	import DatasetteLite, { type DatasettePreset } from '#lib/components/DatasetteLite.svelte';
	import summary from './summary.json';

	type Tab = 'timeline' | 'campuses' | 'countries';
	let tab = $state<Tab>('timeline');

	const timelineRows = summary.powerTimeline.map((q) => ({
		...q,
		group: q.projected ? 'Projected (2027–28)' : 'Tracked (2024–26)',
		gw: Number((q.power_mw / 1000).toFixed(2))
	}));

	const campusRows = summary.topCampuses.slice(0, 10).map((c) => ({
		...c,
		shortName: c.name.length > 26 ? c.name.slice(0, 24) + '…' : c.name,
		group: c.country === 'United States' ? 'United States' : 'Outside US'
	}));

	const countryRows = summary.byCountry.slice(0, 8).map((c) => ({
		...c,
		group: c.country === 'United States' ? 'United States' : 'Other'
	}));

	function sqlUrl(sql: string): string {
		return `/epoch-ai-compute?sql=${encodeURIComponent(sql.trim())}`;
	}

	const presets: DatasettePreset[] = [
		{
			label: 'Biggest campuses (MW)',
			path: sqlUrl(`
SELECT name, owner, country, round(current_power_mw) AS power_mw,
       round(current_h100_equivalents / 1000) AS h100e_k,
       round(capital_cost_usd_b, 1) AS capex_usd_b, current_chip_types
FROM data_centers
ORDER BY current_power_mw DESC
LIMIT 25
			`)
		},
		{
			label: 'Power by country',
			path: '/epoch-ai-compute/v_power_by_country'
		},
		{
			label: 'Chip generations (joined)',
			path: '/epoch-ai-compute/v_clusters_by_chip'
		},
		{
			label: '2027–2030 gigawatt pipeline',
			path: sqlUrl(`
SELECT data_center, date, round(power_mw) AS power_mw,
       round(h100_equivalents / 1e6, 2) AS h100e_m,
       substr(construction_status, 1, 140) AS milestone
FROM data_center_timelines
WHERE date >= '2027-01-01' AND power_mw >= 1000
ORDER BY power_mw DESC
LIMIT 25
			`)
		},
		{
			label: 'Open vs closed models (2025–26)',
			path: sqlUrl(`
SELECT substr(publication_date, 1, 4) AS year,
       coalesce(nullif(open_weights, ''), 'Unknown') AS open_weights,
       count(*) AS models,
       round(avg(log10(training_compute_flop)), 2) AS avg_log10_flop
FROM notable_ai_models
WHERE publication_date >= '2024-01-01' AND training_compute_flop > 0
GROUP BY year, open_weights
ORDER BY year DESC, models DESC
			`)
		},
		{
			label: 'All 5 tables',
			path: '/epoch-ai-compute'
		}
	];
</script>

<figure class="not-prose my-8 border-t border-stone-300 bg-white pt-0 pb-2">
	<div class="mb-3 h-1.5 w-9 bg-[#e3120b]"></div>

	<div class="flex flex-wrap items-start justify-between gap-3">
		<div class="max-w-lg">
			<div class="text-[17px] font-bold leading-snug tracking-tight text-stone-950">
				{#if tab === 'timeline'}
					Tracked AI campus power jumped 34× from early 2024 to late 2026 — and doubles again by 2028
				{:else if tab === 'campuses'}
					Single AI campuses now draw over 1 gigawatt each
				{:else}
					The United States holds 82% of tracked hyperscale AI power
				{/if}
			</div>
			<p class="mt-1 text-xs text-stone-500">
				{#if tab === 'timeline'}
					Cumulative power capacity (GW) across {summary.counts.data_centers} tracked hyperscale AI
					campuses (projected pipeline from 2027)
				{:else if tab === 'campuses'}
					Current operational power capacity (MW) for the 10 largest tracked AI data centers
				{:else}
					Current operational power (MW) across {summary.counts.data_centers} tracked campuses by
					country
				{/if}
			</p>
		</div>

		<div class="flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 p-0.5 text-xs">
			{#each [['timeline', 'Buildout'], ['campuses', 'Top campuses'], ['countries', 'Countries']] as [key, label] (key)}
				<button
					type="button"
					onclick={() => (tab = key as Tab)}
					class="rounded px-2.5 py-1 transition-colors {tab === key
						? 'bg-stone-900 font-medium text-white'
						: 'text-stone-600 hover:text-stone-900'}"
				>
					{label}
				</button>
			{/each}
		</div>
	</div>

	<div class="mt-4" style="height: 300px">
		{#if tab === 'timeline'}
			<BarChart
				data={timelineRows}
				x="quarter"
				y="gw"
				c="group"
				cDomain={['Tracked (2024–26)', 'Projected (2027–28)']}
				cRange={['#e3120b', '#94a3b8']}
				padding={{ left: 36, right: 12, top: 12, bottom: 36 }}
				props={{
					bars: { strokeWidth: 0, radius: 2 },
					xAxis: {
						tickLabelProps: {
							class: 'fill-stone-500 font-mono text-[10px]',
							rotate: -35,
							textAnchor: 'end'
						}
					},
					yAxis: {
						format: (v: number) => `${v} GW`,
						tickLabelProps: { class: 'fill-stone-500 font-mono text-[10px]' }
					}
				}}
			>
				{#snippet tooltip()}
					<Tooltip.Root>
						{#snippet children({ data })}
							<Tooltip.Header>{data.quarter}</Tooltip.Header>
							<Tooltip.List>
								<Tooltip.Item label="Power" value="{data.gw} GW ({data.power_mw.toLocaleString()} MW)" />
								<Tooltip.Item label="Compute" value="{data.h100e_m}M H100e" />
								<Tooltip.Item label="Active sites" value={String(data.active_campuses)} />
							</Tooltip.List>
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</BarChart>
		{:else if tab === 'campuses'}
			<BarChart
				data={campusRows}
				x="power_mw"
				y="shortName"
				orientation="horizontal"
				c="group"
				cDomain={['United States', 'Outside US']}
				cRange={['#076fa1', '#e3120b']}
				padding={{ left: 168, right: 18, top: 8, bottom: 26 }}
				props={{
					bars: { strokeWidth: 0, radius: 2 },
					xAxis: {
						format: (v: number) => `${v} MW`,
						tickLabelProps: { class: 'fill-stone-500 font-mono text-[10px]' }
					},
					yAxis: {
						tickLabelProps: { class: 'fill-stone-700 font-mono text-[10px]' }
					}
				}}
			>
				{#snippet tooltip()}
					<Tooltip.Root>
						{#snippet children({ data })}
							<Tooltip.Header>{data.name}</Tooltip.Header>
							<Tooltip.List>
								<Tooltip.Item label="Owner" value={data.owner || '—'} />
								<Tooltip.Item label="Power" value="{data.power_mw.toLocaleString()} MW" />
								<Tooltip.Item label="Compute" value="{data.h100e_k.toLocaleString()}k H100e" />
								<Tooltip.Item label="Capex" value="${data.capex_b}B" />
							</Tooltip.List>
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</BarChart>
		{:else}
			<BarChart
				data={countryRows}
				x="power_mw"
				y="country"
				orientation="horizontal"
				c="group"
				cDomain={['United States', 'Other']}
				cRange={['#076fa1', '#e3120b']}
				padding={{ left: 128, right: 18, top: 8, bottom: 26 }}
				props={{
					bars: { strokeWidth: 0, radius: 2 },
					xAxis: {
						format: (v: number) => `${(v / 1000).toFixed(0)} GW`,
						tickLabelProps: { class: 'fill-stone-500 font-mono text-[10px]' }
					},
					yAxis: {
						tickLabelProps: { class: 'fill-stone-700 font-mono text-[10px]' }
					}
				}}
			>
				{#snippet tooltip()}
					<Tooltip.Root>
						{#snippet children({ data })}
							<Tooltip.Header>{data.country}</Tooltip.Header>
							<Tooltip.List>
								<Tooltip.Item label="Power" value="{data.power_mw.toLocaleString()} MW" />
								<Tooltip.Item label="Campuses" value={String(data.campuses)} />
								<Tooltip.Item label="Compute" value="{data.h100e_m}M H100e" />
								<Tooltip.Item label="Capex" value="${data.capex_b}B" />
							</Tooltip.List>
						{/snippet}
					</Tooltip.Root>
				{/snippet}
			</BarChart>
		{/if}
	</div>

	<div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-400">
		<span>
			Source: {summary.source}, snapshot {summary.generated} ·
			{summary.counts.data_centers} campuses, {summary.counts.gpu_clusters} GPU clusters,
			{summary.counts.ml_hardware} chips, {summary.counts.notable_ai_models.toLocaleString()} models
		</span>
		<span class="font-mono">SQLite {summary.dbSizeKb} KB</span>
	</div>
</figure>

<DatasetteLite
	src={summary.dbPath}
	path={presets[0].path}
	title="Query the Epoch AI compute database (SQLite in browser)"
	subtitle="{summary.counts.data_centers} data centers, {summary.counts.timelines} timeline milestones, {summary.counts.gpu_clusters} GPU clusters, {summary.counts.ml_hardware} chips, and {summary.counts.notable_ai_models.toLocaleString()} notable AI models ({summary.dbSizeKb} KB .db)."
	{presets}
/>
