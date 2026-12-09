<script lang="ts">
	import { browser } from '$app/env';
	import CodeRunner from '#lib/components/CodeRunner.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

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
</script>

<svelte:head>
	<title>Live code blocks with CodeRunner — khalido.org</title>
</svelte:head>

<article class="max-w-3xl">
	<header class="mb-6">
		<h1 class="text-3xl font-bold tracking-tight text-stone-900">Live code blocks with CodeRunner</h1>
		<div class="mt-2 flex items-center gap-3 text-xs text-stone-500">
			<time datetime="2026-03-09">2026-03-09</time>
			<span class="rounded bg-stone-100 px-1.5 py-0.5 text-stone-600">#javascript</span>
			<span class="rounded bg-stone-100 px-1.5 py-0.5 text-stone-600">#dataviz</span>
		</div>
	</header>

	<div class="prose max-w-none">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html data.introHtml}

		<h2>Fibonacci sequence</h2>
		{#if browser}
			<CodeRunner collapsed={false} code={fibCode} />
		{/if}

		<h2>Interactive chart with Inputs</h2>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html data.inputsAiHtml}
		{#if browser}
			<CodeRunner collapsed={false} code={plotCode} />
		{/if}
	</div>
</article>
