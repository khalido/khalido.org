<script lang="ts">
	import { browser } from '$app/env';
	import ArticleLayout from '#lib/components/ArticleLayout.svelte';
	import CodeRunner from '#lib/components/CodeRunner.svelte';
	import QuickChart from '#lib/components/QuickChart.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const meta = {
		slug: 'coderunner',
		drawer: 'posts' as const,
		title: 'Live code blocks with CodeRunner',
		hasExplicitTitle: true,
		date: '2026-03-09',
		summary: 'Runnable JavaScript, reactive cells, Observable Plot charts, and CSV parsing inside blog posts.',
		tags: ['javascript', 'dataviz', 'blogging'],
		mdUrl: null
	};

	const headings = [
		{ depth: 2, slug: 'fibonacci-sequence', text: 'Fibonacci sequence' },
		{ depth: 2, slug: 'interactive-chart-with-inputs', text: 'Interactive chart with Inputs' },
		{ depth: 2, slug: 'reactive-cells-and-tables', text: 'Reactive cells & tables' },
		{ depth: 2, slug: 'quickchart-component', text: 'QuickChart component' },
		{ depth: 2, slug: 'csv-data', text: 'CSV data' }
	];

	const fibCode = `function fib(n) {
  const seq = [0, 1];
  for (let i = 2; i < n; i++) seq.push(seq[i - 1] + seq[i - 2]);
  return seq;
}

const nums = fib(20);
console.log(nums.join(", "));`;

	const plotCode = `const n = Inputs.slider(10, 200, { value: 50, label: "Points", step: 1 });
const color = Inputs.select(["#1e40af", "#dc2626", "#059669", "#7c3aed"], { label: "Color" });
const showDots = Inputs.checkbox({ label: "Show dots", value: true });

const data = Array.from({length: n.value}, (_, i) => ({
  x: i,
  y: Math.sin(i / 5) * 10 + Math.random() * 3,
}));

return Plot.plot({
  width: 600, height: 200,
  y: { grid: true },
  marks: [
    Plot.lineY(data, { x: "x", y: "y", stroke: color.value, strokeWidth: 1.5 }),
    showDots.value ? Plot.dot(data, { x: "x", y: "y", fill: color.value, r: 2 }) : null,
  ].filter(Boolean),
});`;

	const sharedCellA = `const months = Inputs.slider(6, 48, { value: 18, label: "Months", step: 6 });
const data = await fetchJson("/data/oil/prices.json");
const slice = data.brent.filter((d) => d.value !== null).slice(-months.value);
cells.oilSlice = slice;
console.log(\`Published \${slice.length} months (avg $\${stats.mean(slice.map((d) => d.value)).toFixed(2)})\`);`;

	const sharedCellB = `const slice = cells.oilSlice ?? [];
return Inputs.table(
  [...slice].reverse().map((d) => ({ Date: d.date, "Brent ($/bbl)": d.value })),
  { maxRows: 8 }
);`;

	const csvCode = `const res = await fetch("https://raw.githubusercontent.com/datasets/oil-prices/refs/heads/main/data/brent-daily.csv");
const oil = csvParse(await res.text(), autoType);

return Plot.plot({
  width: 600, height: 250,
  style: { background: "transparent" },
  x: { label: null },
  y: { grid: true, label: "$/barrel" },
  marks: [
    Plot.areaY(oil, { x: "Date", y: "Price", fill: "#6366f1", fillOpacity: 0.05 }),
    Plot.lineY(oil, { x: "Date", y: "Price", stroke: "#018CD4", strokeWidth: 1, tip: true }),
    Plot.ruleY([0]),
  ],
});`;
</script>

<svelte:head>
	<title>Live code blocks with CodeRunner — khalido.org</title>
</svelte:head>

<ArticleLayout {meta} {headings}>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html data.introHtml}

	<h2 id="fibonacci-sequence">Fibonacci sequence</h2>
	{#if browser}
		<CodeRunner collapsed={false} code={fibCode} />
	{/if}

	<h2 id="interactive-chart-with-inputs">Interactive chart with Inputs</h2>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html data.inputsAiHtml}
	{#if browser}
		<CodeRunner collapsed={false} code={plotCode} />
	{/if}

	<h2 id="reactive-cells-and-tables">Reactive cells &amp; tables</h2>
	{#if browser}
		<CodeRunner collapsed={false} title="Cell A — fetchJson + cells.oilSlice" code={sharedCellA} />
		<CodeRunner collapsed={false} title="Cell B — reacts automatically + Inputs.table" code={sharedCellB} />
	{/if}

	<h2 id="quickchart-component">QuickChart component</h2>
	{#if browser}
		<QuickChart
			src="/data/oil/prices.json"
			path="brent"
			x="date"
			y="value"
			type="area"
			limit={60}
			yPrefix="$"
			title="Brent crude (last 5 years, nominal)"
			subtitle="Drop-in <QuickChart /> powered by LayerChart 2.16"
		/>
	{/if}

	<h2 id="csv-data">CSV data</h2>
	{#if browser}
		<CodeRunner collapsed={false} code={csvCode} />
	{/if}
</ArticleLayout>
