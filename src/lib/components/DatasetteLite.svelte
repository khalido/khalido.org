<script lang="ts">
	import type { Attachment } from 'svelte/attachments';

	const DATASETTE_LITE_SCRIPT =
		'https://unpkg.com/datasette-lite@0.1.0-alpha.3/dist/datasette-lite.js';

	const DEFAULT_CSS = `
		body { font-family: system-ui, -apple-system, sans-serif; color: #1c1917; background: #ffffff; }
		header, nav.crumbs { background: #fafaf9; border-bottom: 1px solid #e7e5e4; }
		a { color: #1d4ed8; }
		table.rows-and-columns th { background: #fafaf9; font-size: 12px; }
		table.rows-and-columns td { font-size: 13px; }
		textarea.sql-editor, pre, code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
	`.trim();

	export interface DatasettePreset {
		label: string;
		path: string;
	}

	interface Props {
		src?: string;
		csv?: string;
		path?: string;
		title?: string;
		subtitle?: string;
		hide?: string;
		height?: string;
		eager?: boolean;
		presets?: DatasettePreset[];
	}

	let {
		src,
		csv,
		path = '/',
		title = 'Interactive SQLite explorer',
		subtitle = 'Runs full Python + Datasette + SQLite locally in your browser via Pyodide WebAssembly.',
		hide = 'footer',
		height = '34rem',
		eager = false,
		presets = []
	}: Props = $props();

	let launched = $state(false);
	let scriptReady = $state(false);
	let activePath = $state('');
	let status = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
	let logLine = $state('');
	let errorMsg = $state('');

	type DatasetteElement = HTMLElement & {
		navigate?: (p: string) => void;
		terminate?: () => void;
	};

	let dsEl: DatasetteElement | null = null;
	let scriptPromise: Promise<void> | null = null;

	function ensureScript(): Promise<void> {
		if (typeof customElements !== 'undefined' && customElements.get('datasette-lite')) {
			return Promise.resolve();
		}
		if (scriptPromise) return scriptPromise;

		scriptPromise = new Promise((resolve, reject) => {
			const existing = document.querySelector<HTMLScriptElement>(
				`script[src="${DATASETTE_LITE_SCRIPT}"]`
			);
			if (existing) {
				if (customElements.get('datasette-lite')) {
					resolve();
					return;
				}
				existing.addEventListener('load', () => resolve(), { once: true });
				existing.addEventListener('error', () => reject(new Error('Failed to load datasette-lite')), {
					once: true
				});
				return;
			}
			const s = document.createElement('script');
			s.type = 'module';
			s.src = DATASETTE_LITE_SCRIPT;
			s.onload = () => resolve();
			s.onerror = () => reject(new Error('Failed to load datasette-lite from unpkg'));
			document.head.appendChild(s);
		});
		return scriptPromise;
	}

	async function launch(targetPath: string) {
		launched = true;
		activePath = targetPath;
		errorMsg = '';
		if (status !== 'ready') {
			status = 'loading';
			logLine = 'Loading Datasette Lite runtime…';
		}

		try {
			await ensureScript();
			scriptReady = true;
			if (dsEl) {
				if (dsEl.navigate) dsEl.navigate(targetPath);
				else dsEl.setAttribute('path', targetPath);
			}
		} catch (err) {
			status = 'error';
			errorMsg = err instanceof Error ? err.message : String(err);
		}
	}

	const attachDatasette: Attachment<HTMLElement> = (node) => {
		const el = node as DatasetteElement;
		dsEl = el;

		const onLog = (e: Event) => {
			const detail = (e as CustomEvent<string>).detail;
			if (typeof detail === 'string') logLine = detail;
		};
		const onReady = () => {
			status = 'ready';
			logLine = '';
		};
		const onNavigate = (e: Event) => {
			const detail = (e as CustomEvent<{ path?: string }>).detail;
			if (detail?.path) activePath = detail.path;
		};
		const onError = (e: Event) => {
			const detail = (e as CustomEvent<Error | string>).detail;
			status = 'error';
			errorMsg =
				detail instanceof Error
					? detail.message
					: typeof detail === 'string'
						? detail
						: 'Datasette Lite failed to start';
		};

		el.addEventListener('datasette-log', onLog);
		el.addEventListener('datasette-ready', onReady);
		el.addEventListener('datasette-navigate', onNavigate);
		el.addEventListener('datasette-error', onError);

		return () => {
			el.removeEventListener('datasette-log', onLog);
			el.removeEventListener('datasette-ready', onReady);
			el.removeEventListener('datasette-navigate', onNavigate);
			el.removeEventListener('datasette-error', onError);
			el.terminate?.();
			if (dsEl === el) dsEl = null;
		};
	};

	const autoLaunch: Attachment<HTMLElement> = () => {
		if (eager && !launched) {
			void launch(path);
		}
	};
</script>

<div
	{@attach autoLaunch}
	class="not-prose my-6 overflow-hidden rounded-lg border border-stone-200 bg-white"
>
	<div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-4 py-2.5">
		<div class="min-w-0">
			<div class="text-sm font-semibold text-stone-900">{title}</div>
			{#if !launched && subtitle}
				<p class="mt-0.5 text-xs text-stone-500">{subtitle}</p>
			{:else if status === 'loading' && logLine}
				<p class="mt-0.5 font-mono text-[11px] text-stone-500">{logLine}</p>
			{/if}
		</div>
		<div class="flex items-center gap-2 text-xs">
			{#if src}
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a
					href={src}
					download
					class="rounded border border-stone-200 bg-white px-2.5 py-1 font-mono text-[11px] text-stone-600 transition-colors hover:border-stone-400 hover:text-stone-900"
				>
					.db ↓
				</a>
				<!-- eslint-enable -->
			{/if}
			{#if !launched}
				<button
					type="button"
					onclick={() => launch(path)}
					class="rounded bg-stone-900 px-3 py-1 font-medium text-white transition-colors hover:bg-stone-700"
				>
					Launch SQL explorer
				</button>
			{:else if status === 'ready'}
				<span class="font-mono text-[11px] text-emerald-700">● live in browser</span>
			{/if}
		</div>
	</div>

	{#if presets.length > 0}
		<div class="flex flex-wrap items-center gap-1.5 border-b border-stone-100 bg-white px-4 py-2 text-xs">
			<span class="mr-1 font-mono text-[11px] text-stone-400">Queries:</span>
			{#each presets as preset (preset.label)}
				<button
					type="button"
					onclick={() => launch(preset.path)}
					class="rounded border px-2 py-0.5 transition-colors {activePath === preset.path && launched
						? 'border-stone-900 bg-stone-900 text-white'
						: 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-400 hover:bg-stone-100'}"
				>
					{preset.label}
				</button>
			{/each}
		</div>
	{/if}

	{#if errorMsg}
		<div class="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
			{errorMsg}
		</div>
	{/if}

	{#if launched && scriptReady}
		<datasette-lite
			{@attach attachDatasette}
			{src}
			{csv}
			path={activePath || path}
			{hide}
			service-worker="/datasette-lite/sw.js"
			css={DEFAULT_CSS}
			style="display: block; width: 100%; height: {height};"
		></datasette-lite>
	{:else if launched}
		<div class="flex items-center justify-center bg-stone-50/50 px-6 py-12 font-mono text-xs text-stone-500">
			{logLine || 'Loading Datasette Lite…'}
		</div>
	{:else}
		<div class="flex flex-col items-center justify-center gap-2 bg-stone-50/50 px-6 py-10 text-center">
			<p class="max-w-md text-sm text-stone-600">
				Click any query above or launch Datasette Lite to inspect every table, facet columns, and run
				custom SQL locally (downloads ~10&nbsp;MB Pyodide WASM once, cached by your browser).
			</p>
			<button
				type="button"
				onclick={() => launch(path)}
				class="mt-1 rounded-md border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-stone-900 shadow-xs transition-colors hover:border-stone-900"
			>
				Load Datasette Lite
			</button>
		</div>
	{/if}
</div>
