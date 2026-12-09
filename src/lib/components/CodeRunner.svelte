<script lang="ts">
	import { onMount } from 'svelte';

	// Observable-style live editable JS cell.
	// Built-in globals (no imports needed):
	//   Plot, csvParse, tsvParse, autoType,
	//   Inputs (slider, select, checkbox, text, table), table,
	//   fetchJson, fetchCsv, cells (shared reactive cell store across blocks on the page),
	//   html, stats (sum, mean, median, min, max, extent, range)
	let {
		code = '',
		lang = 'js',
		collapsed = true,
		title = '',
		caption = ''
	}: {
		code?: string;
		lang?: string;
		collapsed?: boolean;
		title?: string;
		caption?: string;
	} = $props();

	let editableCode = $state('');
	let showCode = $state(false);
	let output = $state('');
	let running = $state(false);
	let htmlOutput = $state<HTMLElement | SVGElement | null>(null);
	let copied = $state(false);
	let hasError = $state(false);
	let editorPre = $state<HTMLPreElement | null>(null);

	// Keep initial code/collapsed synced when props change externally
	let lastPropCode = '';
	$effect(() => {
		const trimmed = code.trim();
		if (trimmed !== lastPropCode) {
			lastPropCode = trimmed;
			editableCode = trimmed;
			showCode = !collapsed;
		}
	});

	// --- Lightweight zero-dependency JS syntax highlighter (no external CDN) ---
	const JS_KEYWORDS = new Set([
		'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default',
		'delete', 'do', 'else', 'export', 'extends', 'false', 'finally', 'for', 'from',
		'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'null', 'of', 'return',
		'switch', 'this', 'throw', 'true', 'try', 'typeof', 'undefined', 'var', 'void', 'while', 'yield'
	]);
	const JS_BUILTINS = new Set([
		'Plot', 'Inputs', 'table', 'cells', 'fetchJson', 'fetchCsv', 'csvParse', 'tsvParse',
		'autoType', 'html', 'stats', 'console', 'Math', 'Array', 'Object', 'Date', 'JSON', 'Promise', 'fetch'
	]);

	function escapeHtml(str: string): string {
		return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	}

	function highlightJs(src: string): string {
		const tokenRe =
			/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g;
		let out = '';
		let last = 0;
		for (const m of src.matchAll(tokenRe)) {
			const idx = m.index ?? 0;
			if (idx > last) out += escapeHtml(src.slice(last, idx));
			const tok = m[0];
			if (tok.startsWith('//') || tok.startsWith('/*')) {
				out += `<span class="cr-tok-com">${escapeHtml(tok)}</span>`;
			} else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
				out += `<span class="cr-tok-str">${escapeHtml(tok)}</span>`;
			} else if (/^\d/.test(tok)) {
				out += `<span class="cr-tok-num">${tok}</span>`;
			} else if (JS_KEYWORDS.has(tok)) {
				out += `<span class="cr-tok-kw">${tok}</span>`;
			} else if (JS_BUILTINS.has(tok)) {
				out += `<span class="cr-tok-bi">${tok}</span>`;
			} else {
				out += escapeHtml(tok);
			}
			last = idx + tok.length;
		}
		if (last < src.length) out += escapeHtml(src.slice(last));
		return out;
	}

	const highlighted = $derived(highlightJs(editableCode));

	// --- Shared page-level caches + reactive Observable-style cell bus ---
	interface CellBus {
		path: string;
		values: Record<string, unknown>;
		listeners: Array<{ id: number; keys: string[]; notify: () => void }>;
		fetchCache: Record<string, Promise<unknown>>;
	}

	const g = globalThis as unknown as {
		__cr_libs?: Record<string, Promise<unknown>>;
		__cr_bus?: CellBus;
		__cr_next_id?: number;
	};
	const libCache = (g.__cr_libs ??= {});
	const cellId = (g.__cr_next_id = (g.__cr_next_id ?? 0) + 1);

	function getBus(): CellBus {
		const path = typeof location !== 'undefined' ? location.pathname : '';
		if (!g.__cr_bus || g.__cr_bus.path !== path) {
			g.__cr_bus = { path, values: {}, listeners: [], fetchCache: {} };
		}
		return g.__cr_bus;
	}

	async function getLib<T>(name: string, loader: () => Promise<T>): Promise<T> {
		if (!libCache[name]) libCache[name] = loader();
		return libCache[name] as Promise<T>;
	}

	// Track input values across re-renders so sliders/selects keep their state
	let inputValues: Record<number, unknown> = {};
	let createdInputElements: HTMLElement[] = [];

	function buildTable(
		rows: Array<Record<string, unknown>>,
		opts: { columns?: string[]; maxRows?: number } = {}
	): HTMLElement {
		const wrap = document.createElement('div');
		wrap.className = 'cr-table-wrap';
		if (!Array.isArray(rows) || rows.length === 0) {
			wrap.textContent = '(empty table)';
			wrap.style.cssText = 'padding:10px 12px;font-size:12px;color:#78716c';
			return wrap;
		}
		const maxRows = opts.maxRows ?? 100;
		const shown = rows.slice(0, maxRows);
		const cols =
			opts.columns && opts.columns.length > 0
				? opts.columns
				: Object.keys(shown[0] ?? {});

		const tbl = document.createElement('table');
		tbl.className = 'cr-table';

		const thead = document.createElement('thead');
		const htr = document.createElement('tr');
		for (const col of cols) {
			const th = document.createElement('th');
			th.textContent = col;
			htr.appendChild(th);
		}
		thead.appendChild(htr);
		tbl.appendChild(thead);

		const tbody = document.createElement('tbody');
		for (const row of shown) {
			const tr = document.createElement('tr');
			for (const col of cols) {
				const td = document.createElement('td');
				const v = row[col];
				if (v instanceof Date) {
					td.textContent = v.toISOString().slice(0, 10);
					td.className = 'cr-num';
				} else if (typeof v === 'number') {
					td.textContent = Number.isInteger(v) ? String(v) : v.toFixed(2);
					td.className = 'cr-num';
				} else {
					td.textContent = v === null || v === undefined ? '' : String(v);
				}
				tr.appendChild(td);
			}
			tbody.appendChild(tr);
		}
		tbl.appendChild(tbody);
		wrap.appendChild(tbl);

		if (rows.length > maxRows) {
			const foot = document.createElement('div');
			foot.style.cssText =
				'padding:4px 10px;font-size:11px;color:#78716c;border-top:1px solid #e7e5e4;background:#fafaf9';
			foot.textContent = `Showing ${maxRows} of ${rows.length} rows`;
			wrap.appendChild(foot);
		}
		return wrap;
	}

	function createInputs() {
		let counter = 0;
		createdInputElements = [];

		const style = <T extends { style: CSSStyleDeclaration }>(
			el: T,
			styles: Partial<CSSStyleDeclaration>
		): T => {
			Object.assign(el.style, styles);
			return el;
		};

		const labelStyle: Partial<CSSStyleDeclaration> = {
			display: 'inline-flex',
			alignItems: 'center',
			gap: '6px',
			fontSize: '13px',
			fontFamily: 'system-ui, sans-serif',
			color: '#374151'
		};

		const inputElStyle: Partial<CSSStyleDeclaration> = {
			fontSize: '13px',
			fontFamily: 'system-ui, sans-serif',
			border: '1px solid #d1d5db',
			borderRadius: '4px',
			padding: '2px 6px',
			outline: 'none',
			background: 'white'
		};

		function register<T>(
			type: 'slider' | 'select' | 'checkbox' | 'text',
			element: HTMLElement,
			defaultValue: T
		) {
			const id = counter++;
			createdInputElements.push(element);

			if (!(id in inputValues)) inputValues[id] = defaultValue;
			setVal(element, type, inputValues[id]);

			const handler = () => {
				inputValues[id] = getVal(element, type);
				void run();
			};
			const input = element.querySelector(
				'input, select'
			) as HTMLInputElement | HTMLSelectElement | null;
			input?.addEventListener('input', handler);

			return {
				get value() {
					return inputValues[id] as T;
				},
				element
			};
		}

		function getVal(el: HTMLElement, type: string): unknown {
			const input = el.querySelector('input, select') as HTMLInputElement | HTMLSelectElement | null;
			if (!input) return '';
			if (type === 'checkbox' && input instanceof HTMLInputElement) return input.checked;
			if (type === 'slider') return Number(input.value);
			return input.value;
		}

		function setVal(el: HTMLElement, type: string, val: unknown) {
			const input = el.querySelector('input, select') as HTMLInputElement | HTMLSelectElement | null;
			if (!input) return;
			if (type === 'checkbox' && input instanceof HTMLInputElement) input.checked = Boolean(val);
			else input.value = String(val ?? '');
			if (type === 'slider') {
				const span = el.querySelector('span');
				if (span) span.textContent = String(val ?? '');
			}
		}

		return {
			slider(min: number, max: number, opts: { value?: number; label?: string; step?: number } = {}) {
				const { value: val = min, label, step = 1 } = opts;
				const wrap = style(document.createElement('label'), labelStyle);
				if (label) wrap.appendChild(document.createTextNode(label + ' '));
				const inp = style(document.createElement('input'), {
					accentColor: '#6366f1',
					cursor: 'pointer'
				});
				inp.type = 'range';
				inp.min = String(min);
				inp.max = String(max);
				inp.step = String(step);
				inp.value = String(val);
				const span = Object.assign(document.createElement('span'), { textContent: String(val) });
				span.style.cssText = 'min-width:2.5em;text-align:right;font-variant-numeric:tabular-nums';
				inp.addEventListener('input', () => {
					span.textContent = inp.value;
				});
				wrap.appendChild(inp);
				wrap.appendChild(document.createTextNode(' '));
				wrap.appendChild(span);
				return register('slider', wrap, val);
			},

			select(options: string[], opts: { value?: string; label?: string } = {}) {
				const { value: val, label } = opts;
				const wrap = style(document.createElement('label'), labelStyle);
				if (label) wrap.appendChild(document.createTextNode(label + ' '));
				const sel = style(document.createElement('select'), { ...inputElStyle, cursor: 'pointer' });
				for (const o of options) {
					const opt = document.createElement('option');
					opt.value = o;
					opt.textContent = o;
					if (o === val) opt.selected = true;
					sel.appendChild(opt);
				}
				wrap.appendChild(sel);
				return register('select', wrap, val ?? options[0]);
			},

			checkbox(opts: { value?: boolean; label?: string } = {}) {
				const { value: val = false, label } = opts;
				const wrap = style(document.createElement('label'), labelStyle);
				wrap.style.cursor = 'pointer';
				const inp = style(document.createElement('input'), {
					accentColor: '#6366f1',
					cursor: 'pointer'
				});
				inp.type = 'checkbox';
				inp.checked = val;
				wrap.appendChild(inp);
				if (label) wrap.appendChild(document.createTextNode(' ' + label));
				return register('checkbox', wrap, val);
			},

			text(opts: { value?: string; label?: string; placeholder?: string } = {}) {
				const { value: val = '', label, placeholder = '' } = opts;
				const wrap = style(document.createElement('label'), labelStyle);
				if (label) wrap.appendChild(document.createTextNode(label + ' '));
				const inp = style(document.createElement('input'), { ...inputElStyle, width: '160px' });
				inp.type = 'text';
				inp.value = val;
				inp.placeholder = placeholder;
				wrap.appendChild(inp);
				return register('text', wrap, val);
			},

			table: buildTable
		};
	}

	// Tiny pure-JS stats helpers (Observable-style without extra deps)
	const stats = {
		sum(arr: number[]): number {
			return arr.reduce((a, b) => a + b, 0);
		},
		mean(arr: number[]): number {
			return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : NaN;
		},
		median(arr: number[]): number {
			if (!arr.length) return NaN;
			const s = [...arr].sort((a, b) => a - b);
			const mid = Math.floor(s.length / 2);
			return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
		},
		min(arr: number[]): number {
			return Math.min(...arr);
		},
		max(arr: number[]): number {
			return Math.max(...arr);
		},
		extent(arr: number[]): [number, number] {
			return [Math.min(...arr), Math.max(...arr)];
		},
		range(start: number, stop?: number, step = 1): number[] {
			const s = stop === undefined ? 0 : start;
			const e = stop === undefined ? start : stop;
			const out: number[] = [];
			for (let v = s; step > 0 ? v < e : v > e; v += step) out.push(v);
			return out;
		}
	};

	function htmlTag(strings: TemplateStringsArray, ...vals: unknown[]): HTMLElement {
		const raw = strings.reduce((acc, s, i) => acc + s + (i < vals.length ? String(vals[i]) : ''), '');
		const wrap = document.createElement('div');
		wrap.style.padding = '10px 12px';
		wrap.innerHTML = raw;
		return wrap;
	}

	async function loadBuiltins(readKeys: string[], writtenKeys: string[]) {
		const [Plot, dsv] = await Promise.all([
			getLib('Plot', () => import('@observablehq/plot')),
			getLib('dsv', () => import('d3-dsv'))
		]);
		const bus = getBus();

		const cells = new Proxy(bus.values, {
			get(target, prop: string) {
				if (typeof prop === 'string' && !readKeys.includes(prop)) readKeys.push(prop);
				return target[prop];
			},
			set(target, prop: string, val: unknown) {
				if (typeof prop === 'string') {
					target[prop] = val;
					if (!writtenKeys.includes(prop)) writtenKeys.push(prop);
				}
				return true;
			}
		});

		const fetchJson = async (url: string) => {
			const key = `json:${url}`;
			if (!bus.fetchCache[key]) {
				bus.fetchCache[key] = fetch(url).then((r) => {
					if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${url}`);
					return r.json();
				});
			}
			return bus.fetchCache[key];
		};

		const fetchCsv = async (url: string) => {
			const key = `csv:${url}`;
			if (!bus.fetchCache[key]) {
				bus.fetchCache[key] = fetch(url)
					.then((r) => {
						if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${url}`);
						return r.text();
					})
					.then((txt) => dsv.csvParse(txt, dsv.autoType));
			}
			return bus.fetchCache[key];
		};

		return {
			Plot,
			csvParse: dsv.csvParse,
			tsvParse: dsv.tsvParse,
			autoType: dsv.autoType,
			Inputs: createInputs(),
			table: buildTable,
			fetchJson,
			fetchCsv,
			cells,
			html: htmlTag,
			stats
		};
	}

	let disposed = false;

	onMount(() => {
		disposed = false;
		void run();
		return () => {
			disposed = true;
			const bus = getBus();
			bus.listeners = bus.listeners.filter((l) => l.id !== cellId);
		};
	});

	async function run() {
		if (disposed) return;
		running = true;
		output = '';
		htmlOutput = null;
		hasError = false;
		const logs: string[] = [];
		const readKeys: string[] = [];
		const writtenKeys: string[] = [];

		const fakeConsole = {
			log: (...args: unknown[]) => logs.push(args.map(formatArg).join(' ')),
			error: (...args: unknown[]) => logs.push('ERROR: ' + args.map(formatArg).join(' ')),
			warn: (...args: unknown[]) => logs.push('WARN: ' + args.map(formatArg).join(' '))
		};

		try {
			const libs = await loadBuiltins(readKeys, writtenKeys);
			const libNames = Object.keys(libs);
			const libValues = Object.values(libs);
			const fn = new Function(
				'console',
				...libNames,
				`"use strict";\nreturn (async () => {\n${editableCode}\n})()`
			);
			const result = await fn(fakeConsole, ...libValues);
			if (disposed) return;

			if (result instanceof HTMLElement || result instanceof SVGElement) {
				if (createdInputElements.length > 0) {
					const container = document.createElement('div');
					const inputRow = document.createElement('div');
					inputRow.style.cssText =
						'display:flex;flex-wrap:wrap;gap:12px;padding:10px 12px;align-items:center;border-bottom:1px solid #e5e7eb';
					for (const el of createdInputElements) inputRow.appendChild(el);
					container.appendChild(inputRow);
					container.appendChild(result);
					htmlOutput = container;
				} else {
					htmlOutput = result;
				}
			} else if (result !== undefined && logs.length === 0) {
				logs.push(formatArg(result));
			}

			if (createdInputElements.length > 0 && !htmlOutput) {
				const inputRow = document.createElement('div');
				inputRow.style.cssText =
					'display:flex;flex-wrap:wrap;gap:12px;padding:10px 12px;align-items:center';
				for (const el of createdInputElements) inputRow.appendChild(el);
				htmlOutput = inputRow;
			}

			// Update subscriptions for keys this cell read
			const bus = getBus();
			bus.listeners = bus.listeners.filter((l) => l.id !== cellId);
			const subscribedKeys = readKeys.filter((k) => !writtenKeys.includes(k));
			if (subscribedKeys.length > 0) {
				bus.listeners.push({
					id: cellId,
					keys: subscribedKeys,
					notify: () => void run()
				});
			}

			// Notify downstream cells subscribed to any key this cell wrote
			if (writtenKeys.length > 0) {
				const toNotify = bus.listeners.filter(
					(l) => l.id !== cellId && l.keys.some((k) => writtenKeys.includes(k))
				);
				for (const listener of toNotify) {
					queueMicrotask(listener.notify);
				}
			}
		} catch (err) {
			hasError = true;
			logs.push(err instanceof Error ? err.message : String(err));
		}

		output = logs.join('\n');
		running = false;
	}

	function formatArg(val: unknown): string {
		if (val === null) return 'null';
		if (val === undefined) return 'undefined';
		if (typeof val === 'object') {
			try {
				return JSON.stringify(val, null, 2);
			} catch {
				return String(val);
			}
		}
		return String(val);
	}

	function mountHtml(node: HTMLElement) {
		$effect(() => {
			if (htmlOutput) {
				node.replaceChildren(htmlOutput);
			} else {
				node.replaceChildren();
			}
		});
	}

	function syncScroll(e: Event) {
		const ta = e.target as HTMLTextAreaElement;
		if (editorPre) {
			editorPre.scrollTop = ta.scrollTop;
			editorPre.scrollLeft = ta.scrollLeft;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault();
			void run();
		} else if (e.key === 'Tab') {
			e.preventDefault();
			const ta = e.target as HTMLTextAreaElement;
			const start = ta.selectionStart;
			const end = ta.selectionEnd;
			editableCode = editableCode.substring(0, start) + '  ' + editableCode.substring(end);
			requestAnimationFrame(() => {
				ta.selectionStart = ta.selectionEnd = start + 2;
			});
		}
	}

	function resetCode() {
		editableCode = code.trim();
		inputValues = {};
		void run();
	}

	async function copyCode() {
		await navigator.clipboard.writeText(editableCode);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
</script>

<div class="cr-wrap not-prose">
	{#if title}
		<div class="cr-title">{title}</div>
	{/if}
	{#if showCode}
		<div class="cr-toolbar">
			<span class="cr-lang">{lang}</span>
			<div class="cr-buttons">
				{#if editableCode !== code.trim()}
					<button type="button" onclick={resetCode} class="cr-btn cr-btn-light">↺ Reset</button>
				{/if}
				<button type="button" onclick={copyCode} class="cr-btn cr-btn-light" title="Copy code">
					{copied ? '✓' : '⎘'}
				</button>
				<button
					type="button"
					onclick={() => run()}
					disabled={running}
					class="cr-btn cr-btn-run"
					title="Run (⌘/Ctrl+Enter)"
				>
					▶
				</button>
				<button type="button" onclick={() => (showCode = false)} class="cr-btn cr-btn-light">
					Hide code
				</button>
			</div>
		</div>
		<div class="cr-editor">
			<pre bind:this={editorPre} aria-hidden="true" class="cr-pre"><code><!-- eslint-disable-next-line svelte/no-at-html-tags -->{@html highlighted + '\n'}</code></pre>
			<textarea
				bind:value={editableCode}
				oninput={syncScroll}
				onscroll={syncScroll}
				onkeydown={handleKeydown}
				spellcheck="false"
				aria-label={title ? `Code editor: ${title}` : 'Live JavaScript code editor'}
				class="cr-textarea"
			></textarea>
		</div>
	{/if}
	{#if running}
		<div class="cr-running">Running...</div>
	{/if}
	{#if output}
		<div class="cr-output" class:cr-error={hasError}>{output}</div>
	{/if}
	<div use:mountHtml class="cr-html" class:cr-html-visible={Boolean(htmlOutput)}></div>
	{#if !showCode}
		<button type="button" onclick={() => (showCode = true)} class="cr-show-code">
			View source
		</button>
	{/if}
	{#if caption}
		<div class="cr-caption">{caption}</div>
	{/if}
</div>

<style>
	.cr-wrap {
		margin: 1rem 0;
		border: 1px solid #e5e7eb;
		border-radius: 8px;
		overflow: hidden;
		--cr-font: 'SF Mono', ui-monospace, Menlo, Consolas, 'Liberation Mono', monospace;
		--cr-size: 13px;
		--cr-line: 1.5;
		--cr-pad: 12px;
	}
	.cr-title {
		padding: 8px 12px 0;
		font-size: 14px;
		font-weight: 600;
		color: #374151;
	}
	.cr-caption {
		padding: 6px 12px 8px;
		font-size: 12px;
		color: #6b7280;
	}
	.cr-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: #f9fafb;
		padding: 6px 12px;
		border-bottom: 1px solid #e5e7eb;
	}
	.cr-lang {
		font-size: 12px;
		color: #6b7280;
		font-family: var(--cr-font);
	}
	.cr-buttons {
		display: flex;
		gap: 4px;
	}
	.cr-btn {
		font-size: 12px;
		padding: 3px 10px;
		border: none;
		border-radius: 4px;
		cursor: pointer;
	}
	.cr-btn-run {
		background: #6b7280;
		color: white;
	}
	.cr-btn-run:hover {
		background: #4b5563;
	}
	.cr-btn-run:disabled {
		opacity: 0.5;
	}
	.cr-btn-light {
		background: #e5e7eb;
		color: #374151;
	}
	.cr-btn-light:hover {
		background: #d1d5db;
	}
	.cr-editor {
		position: relative;
		min-height: 60px;
	}
	.cr-pre {
		margin: 0;
		padding: var(--cr-pad);
		font-family: var(--cr-font);
		font-size: var(--cr-size);
		line-height: var(--cr-line);
		white-space: pre-wrap;
		word-wrap: break-word;
		overflow: auto;
		color: #24292e;
		background: white;
		border: none;
	}
	.cr-textarea {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		padding: var(--cr-pad);
		font-family: var(--cr-font);
		font-size: var(--cr-size);
		line-height: var(--cr-line);
		white-space: pre-wrap;
		word-wrap: break-word;
		color: transparent;
		caret-color: black;
		background: transparent;
		border: none;
		resize: none;
		outline: none;
		overflow: auto;
		box-sizing: border-box;
	}
	:global(.cr-tok-kw) {
		color: #cf222e;
	}
	:global(.cr-tok-str) {
		color: #0a3069;
	}
	:global(.cr-tok-num) {
		color: #0550ae;
	}
	:global(.cr-tok-com) {
		color: #6e7781;
		font-style: italic;
	}
	:global(.cr-tok-bi) {
		color: #8250df;
	}
	.cr-output {
		border-top: 1px solid #e5e7eb;
		background: #1e1e1e;
		color: #d4d4d4;
		padding: var(--cr-pad);
		font-family: var(--cr-font);
		font-size: var(--cr-size);
		white-space: pre-wrap;
	}
	.cr-error {
		color: #f87171;
	}
	.cr-running {
		padding: 8px var(--cr-pad);
		font-size: 12px;
		color: #9ca3af;
		border-top: 1px solid #e5e7eb;
	}
	.cr-html {
		overflow-x: auto;
	}
	.cr-html-visible {
		border-top: 1px solid #e5e7eb;
	}
	:global(.cr-table-wrap) {
		max-height: 280px;
		overflow: auto;
	}
	:global(.cr-table) {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
		font-family: system-ui, sans-serif;
	}
	:global(.cr-table th) {
		position: sticky;
		top: 0;
		background: #f5f5f4;
		text-align: left;
		padding: 6px 10px;
		font-weight: 600;
		color: #44403c;
		border-bottom: 1px solid #e7e5e4;
		white-space: nowrap;
	}
	:global(.cr-table td) {
		padding: 5px 10px;
		border-bottom: 1px solid #f5f5f4;
		color: #292524;
		white-space: nowrap;
	}
	:global(.cr-table td.cr-num) {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-variant-numeric: tabular-nums;
	}
	.cr-show-code {
		display: block;
		width: 100%;
		font-size: 12px;
		padding: 6px 12px;
		background: transparent;
		border: none;
		border-top: 1px solid #e5e7eb;
		text-align: left;
		font-family: var(--cr-font);
		color: #6b7280;
		cursor: pointer;
	}
	.cr-show-code:hover {
		background: #f9fafb;
	}
</style>
