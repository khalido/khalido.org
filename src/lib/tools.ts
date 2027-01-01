export interface ToolReference {
	title: string;
	url: string;
	note?: string;
}

export interface ToolManifestEntry {
	slug: string;
	name: string;
	desc: string;
	category: 'AI' | 'Reading' | 'Utilities';
	tags: string[];
	date: string;
	updated?: string;
	runtime: 'local' | 'byok' | 'worker';
	test?: boolean;
	fullWidth?: boolean;
	references?: ToolReference[];
}

export const TOOLS: ToolManifestEntry[] = [
	{
		slug: 'models',
		name: 'AI Models',
		desc: 'Live Vercel AI Gateway + OpenRouter catalogue — pricing, call estimator, provider tok/s & TTFT, ZDR, HN threads',
		category: 'AI',
		tags: ['ai', 'llm', 'tools'],
		date: '2026-12-08',
		runtime: 'local',
		fullWidth: true,
		references: [
			{ title: 'OpenRouter Models API', url: 'https://openrouter.ai/models', note: 'live pricing & per-provider endpoint telemetry' },
			{ title: 'Vercel AI Gateway', url: 'https://vercel.com/ai-gateway', note: 'curated model catalogue' },
			{ title: 'models.dev', url: 'https://models.dev/', note: 'open model specs reference' },
			{ title: 'HN Algolia Search API', url: 'https://hn.algolia.com/api', note: 'community discussion threads' }
		]
	},
	{
		slug: 'transcribe',
		name: 'Browser Transcribe',
		desc: 'Local speech-to-text in the browser (Transformers.js, Parakeet.js, MoonshineJS) — live mic or audio files',
		category: 'AI',
		tags: ['ai', 'audio', 'webgpu', 'tools'],
		date: '2026-12-08',
		runtime: 'local',
		references: [
			{ title: 'Simon Willison — Running Cohere Transcribe 2 locally', url: 'https://simonwillison.net/2026/Dec/7/transcribe-2/', note: 'inspiration for local browser transcription' },
			{ title: 'Robert Wittams — Earshot: speech to text that stays on your device', url: 'https://robert.wittams.com/posts/earshot/', note: '4-bit Cohere Nano + custom WGSL WebGPU kernels & tab capture' },
			{ title: 'Transformers.js v4', url: 'https://huggingface.co/docs/transformers.js/en/index', note: 'Moonshine & Whisper ONNX runtime' },
			{ title: 'Parakeet.js', url: 'https://github.com/ysdede/parakeet.js', note: 'NVIDIA Parakeet TDT WebGPU/WASM' },
			{ title: 'MoonshineJS', url: 'https://github.com/moonshine-ai/moonshine-js', note: 'streaming VAD + ASR' }
		]
	},
	{
		slug: 'research-agent',
		name: 'Research Agent',
		desc: 'Papers (OpenAlex), Hacker News, trending ML, and page reading — browser-side',
		category: 'AI',
		tags: ['ai', 'agentic', 'tools'],
		date: '2026-07-10',
		runtime: 'byok',
		test: true,
		fullWidth: true,
		references: [
			{ title: 'pi-mono (pi-ai & pi-agent)', url: 'https://github.com/badlogic/pi-mono', note: 'browser-side agent runtime' },
			{ title: 'OpenAlex API', url: 'https://docs.openalex.org/', note: 'keyless academic paper search' }
		]
	},
	{
		slug: 'agent-test',
		name: 'Oil Price Agent',
		desc: 'Pi-agent + pi-ai running browser-side with OpenRouter over the oil & market datasets',
		category: 'AI',
		tags: ['ai', 'oil', 'tools'],
		date: '2026-03-13',
		runtime: 'byok',
		test: true,
		fullWidth: true,
		references: [
			{ title: 'pi-mono (pi-ai & pi-agent)', url: 'https://github.com/badlogic/pi-mono' }
		]
	},
	{
		slug: 'layerchart-test',
		name: 'LayerChart Test',
		desc: 'LayerChart 2.x charts with the oil price dataset',
		category: 'AI',
		tags: ['dataviz', 'oil', 'tools'],
		date: '2026-07-10',
		runtime: 'local',
		test: true,
		references: [
			{ title: 'LayerChart 2.x', url: 'https://next.layerchart.com' }
		]
	},
	{
		slug: 'unwall',
		name: 'Unwall',
		desc: 'Try to bypass article paywalls via archive and cache services',
		category: 'Reading',
		tags: ['reading', 'tools'],
		date: '2026-03-11',
		runtime: 'local'
	},
	{
		slug: 'sydney-clock',
		name: 'Sydney Clock Change',
		desc: 'When do Sydney clocks change? Animated NOAA sunrise/sunset chart with DST & city compare',
		category: 'Utilities',
		tags: ['sydney', 'tools'],
		date: '2026-03-15',
		updated: '2026-12-08',
		runtime: 'local',
		references: [
			{ title: 'NOAA Solar Calculations', url: 'https://gml.noaa.gov/grad/solcalc/calcdetails.html', note: 'pure-math sunrise/sunset equations' },
			{ title: 'Chrome HTML-in-Canvas', url: 'https://developer.chrome.com/docs/web-platform/html-in-canvas', note: 'crisp DOM callouts composited into canvas' }
		]
	},
	{
		slug: 'timezone-converter',
		name: 'Timezone Converter',
		desc: 'Compare two timezones side by side with an interactive 24-hour day/night overlap scrubber',
		category: 'Utilities',
		tags: ['tools'],
		date: '2025-06-23',
		updated: '2026-12-08',
		runtime: 'local',
		references: [
			{ title: 'Chrome HTML-in-Canvas', url: 'https://developer.chrome.com/docs/web-platform/html-in-canvas' }
		]
	},
	{
		slug: 'big-text',
		name: 'Big Text',
		desc: 'Display text, clock, or countdown as large as possible — with poster fonts, themes, PNG export, and shareable links',
		category: 'Utilities',
		tags: ['tools'],
		date: '2026-03-15',
		updated: '2027-01-02',
		runtime: 'local',
		fullWidth: true,
		references: [
			{ title: 'Waltz Works Display (SIL OFL 1.1)', url: 'https://waltz.works/', note: 'variable industrial steel-beam display typeface by Wes Oudshoorn' }
		]
	},
	{
		slug: 'word-counter',
		name: 'Word Counter',
		desc: 'Count words, characters, reading time, and rough token estimates',
		category: 'Utilities',
		tags: ['tools'],
		date: '2025-06-23',
		runtime: 'local'
	}
];

export const PUBLIC_TOOLS: ToolManifestEntry[] = TOOLS.filter((t) => !t.test);

export function getToolBySlug(slug: string): ToolManifestEntry | undefined {
	return TOOLS.find((t) => t.slug === slug);
}
