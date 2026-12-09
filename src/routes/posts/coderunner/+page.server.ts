import { renderMarkdown } from '#lib/server/markdown.ts';
import type { PageServerLoad } from './$types';

export const prerender = true;

const INTRO_MD = `I always wanted a simple way to run some code examples in my blog posts and see output in the browser - like [jupyter](https://jupyter.org/) / [marimo](https://marimo.io/) / [observable](https://observablehq.com/documentation/notebooks/) notebooks.

:::ai
Code blocks below use the CodeRunner component — JavaScript runs directly in the browser. Each block auto-executes on page load and is fully editable (change the code, hit ▶ to re-run). Returning a DOM element renders it below; console.log output appears in a dark panel.

Built-in globals (no imports needed):
- Plot — Observable Plot, concise chart library from the D3 team
- csvParse, tsvParse — parse CSV/TSV strings into arrays of objects (d3-dsv)
- autoType — automatically coerce CSV string values to numbers, dates, etc.
- Inputs — interactive controls (slider, select, checkbox, text) that re-run the code on change
:::`;

const INPUTS_AI_MD = `:::ai
Inputs add interactive controls that re-run the code block when changed. Each returns an object with \`.value\` (current value) and \`.element\` (auto-rendered above the output). Values persist across re-runs so a slider stays where you dragged it.

Available inputs:
- \`Inputs.slider(min, max, {value, label, step})\` — range slider with live numeric display
- \`Inputs.select(options, {value, label})\` — dropdown from an array of choices
- \`Inputs.checkbox({value, label})\` — boolean toggle, defaults to false
- \`Inputs.text({value, label, placeholder})\` — free text input
:::`;

export const load: PageServerLoad = async () => {
	const [intro, inputsAi] = await Promise.all([
		renderMarkdown(INTRO_MD),
		renderMarkdown(INPUTS_AI_MD)
	]);
	return {
		introHtml: intro.html,
		inputsAiHtml: inputsAi.html
	};
};
