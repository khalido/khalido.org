<script lang="ts">
	import type { Attachment } from 'svelte/attachments';

	type ViewMode = 'full' | 'quadrant';
	type Sampler = 'random' | 'halton';

	interface HistoryPoint {
		n: number;
		est: number;
	}

	const CANVAS_SIZE = 380;
	const PI_STR = Math.PI.toFixed(5);

	let viewMode = $state<ViewMode>('full');
	let sampler = $state<Sampler>('random');
	let speed = $state(40); // darts per frame

	// Radical-inverse (van der Corput) sequence in `base`: reflects the base-b digits of `index`
	// across the decimal point (e.g. base 2: 1->0.5, 2->0.25, 3->0.75, 4->0.125...).
	// Pairing coprime bases (2 for x, 3 for y) gives a 2D Halton low-discrepancy sequence that
	// fills [0,1]² evenly without random clumps, cutting integration error from ~1/√n to ~log(n)/n.
	function halton(index: number, base: number): number {
		let f = 1;
		let r = 0;
		let i = index;
		while (i > 0) {
			f /= base;
			r += f * (i % base);
			i = Math.floor(i / base);
		}
		return r;
	}
	let running = $state(false);
	let totalDarts = $state(0);
	let insideDarts = $state(0);
	let history = $state<HistoryPoint[]>([]);

	// Retain up to 25k coordinates in [0,2]² so Full <-> Quadrant view switches redraw the exact
	// same darts; beyond 25k we skip canvas draws (visually saturated anyway) while keeping exact counts.
	const MAX_DRAWN = 25000;
	let coordsX = new Float32Array(MAX_DRAWN);
	let coordsY = new Float32Array(MAX_DRAWN);
	let coordsIn = new Uint8Array(MAX_DRAWN);
	let drawnCount = 0;

	let canvasEl: HTMLCanvasElement | null = null;
	let rafId = 0;

	function stopAnim() {
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		running = false;
	}

	function drawBackdrop(ctx: CanvasRenderingContext2D, size: number) {
		ctx.fillStyle = '#fafaf9';
		ctx.fillRect(0, 0, size, size);

		// Subtle gridlines
		ctx.strokeStyle = '#eceae6';
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (let k = 1; k < 4; k++) {
			const pos = (size * k) / 4;
			ctx.moveTo(pos, 0);
			ctx.lineTo(pos, size);
			ctx.moveTo(0, pos);
			ctx.lineTo(size, pos);
		}
		ctx.stroke();

		// Circle boundary
		ctx.strokeStyle = '#57534e';
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		if (viewMode === 'full') {
			ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
		} else {
			// Quadrant: origin at bottom-left (0, size), radius = size
			ctx.arc(0, size, size - 1, -Math.PI / 2, 0);
		}
		ctx.stroke();
	}

	function drawDot(ctx: CanvasRenderingContext2D, size: number, x: number, y: number, inside: boolean) {
		let px: number;
		let py: number;
		if (viewMode === 'full') {
			px = (x / 2) * size;
			py = (1 - y / 2) * size;
		} else {
			// Map full [0,2]x[0,2] symmetrically into top-right quadrant [0,1]x[0,1]
			px = Math.abs(x - 1) * size;
			py = (1 - Math.abs(y - 1)) * size;
		}
		ctx.fillStyle = inside ? 'rgba(29, 78, 216, 0.55)' : 'rgba(227, 18, 11, 0.45)';
		ctx.fillRect(px - 1.25, py - 1.25, 2.5, 2.5);
	}

	function redrawAll() {
		const c = canvasEl;
		if (!c) return;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const targetPx = Math.round(CANVAS_SIZE * dpr);
		if (c.width !== targetPx || c.height !== targetPx) {
			c.width = targetPx;
			c.height = targetPx;
		}
		const ctx = c.getContext('2d');
		if (!ctx) return;

		ctx.save();
		ctx.scale(dpr, dpr);
		drawBackdrop(ctx, CANVAS_SIZE);
		for (let i = 0; i < drawnCount; i++) {
			drawDot(ctx, CANVAS_SIZE, coordsX[i], coordsY[i], coordsIn[i] === 1);
		}
		ctx.restore();
	}

	function throwDarts(count: number) {
		const c = canvasEl;
		const ctx = c?.getContext('2d') ?? null;
		const dpr = c ? Math.min(window.devicePixelRatio || 1, 2) : 1;

		if (ctx) {
			ctx.save();
			ctx.scale(dpr, dpr);
		}

		let n = totalDarts;
		let inside = insideDarts;
		const nextHistory = history.slice();
		const stride = Math.max(1, Math.floor(count / 20));

		const useHalton = sampler === 'halton';
		for (let i = 1; i <= count; i++) {
			const x = useHalton ? halton(n + 1, 2) * 2 : Math.random() * 2;
			const y = useHalton ? halton(n + 1, 3) * 2 : Math.random() * 2;
			const dx = x - 1;
			const dy = y - 1;
			// Compare squared distance against r² = 1 to avoid Math.sqrt in the tight loop.
			const isIn = dx * dx + dy * dy <= 1;

			n += 1;
			if (isIn) inside += 1;

			if (drawnCount < MAX_DRAWN) {
				coordsX[drawnCount] = x;
				coordsY[drawnCount] = y;
				coordsIn[drawnCount] = isIn ? 1 : 0;
				drawnCount += 1;
				if (ctx) drawDot(ctx, CANVAS_SIZE, x, y, isIn);
			}

			if (i % stride === 0 || i === count) {
				nextHistory.push({ n, est: (inside / n) * 4 });
			}
		}

		if (ctx) ctx.restore();

		if (nextHistory.length > 200) {
			const thinned: HistoryPoint[] = [];
			const step = nextHistory.length / 130;
			for (let idx = 0; idx < nextHistory.length - 1; idx += step) {
				thinned.push(nextHistory[Math.floor(idx)]);
			}
			thinned.push(nextHistory[nextHistory.length - 1]);
			history = thinned;
		} else {
			history = nextHistory;
		}

		totalDarts = n;
		insideDarts = inside;
	}

	function tick() {
		if (!running) return;
		throwDarts(speed);
		rafId = requestAnimationFrame(tick);
	}

	function toggleRun() {
		if (running) {
			stopAnim();
		} else {
			running = true;
			rafId = requestAnimationFrame(tick);
		}
	}

	function resetBoard() {
		stopAnim();
		totalDarts = 0;
		insideDarts = 0;
		drawnCount = 0;
		history = [];
		redrawAll();
	}

	function setViewMode(next: ViewMode) {
		if (viewMode === next) return;
		viewMode = next;
		redrawAll();
	}

	// Re-run the exact same dart count (clamped to 50k) so Random vs. Halton is a direct
	// apples-to-apples comparison of clumping and error at the same n.
	function setSampler(next: Sampler) {
		if (sampler === next) return;
		const targetCount = Math.min(Math.max(totalDarts, 1500), 50000);
		stopAnim();
		sampler = next;
		totalDarts = 0;
		insideDarts = 0;
		drawnCount = 0;
		history = [];
		redrawAll();
		throwDarts(targetCount);
	}

	const attachCanvas: Attachment<HTMLCanvasElement> = (node) => {
		canvasEl = node;
		redrawAll();
		if (totalDarts === 0) {
			// Seed with 1,500 darts on first mount so the canvas and convergence plot are alive
			throwDarts(1500);
		}

		// Pause rAF automatically when scrolled offscreen.
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0] && !entries[0].isIntersecting && running) stopAnim();
			},
			{ threshold: 0.05 }
		);
		observer.observe(node);

		// Re-subscribe when devicePixelRatio changes (page zoom or dragging between displays)
		// and redraw immediately so resizing the canvas backing store never flashes blank.
		let dprMql: MediaQueryList | null = null;
		const watchDpr = () => {
			dprMql?.removeEventListener('change', onDprChange);
			dprMql = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
			dprMql.addEventListener('change', onDprChange);
		};
		const onDprChange = () => {
			redrawAll();
			watchDpr();
		};
		watchDpr();

		const resizeObserver = new ResizeObserver(() => redrawAll());
		resizeObserver.observe(node);

		return () => {
			observer.disconnect();
			resizeObserver.disconnect();
			dprMql?.removeEventListener('change', onDprChange);
			stopAnim();
			canvasEl = null;
		};
	};

	const piEstimate = $derived(totalDarts > 0 ? (insideDarts / totalDarts) * 4 : 0);
	const piError = $derived(totalDarts > 0 ? Math.abs(piEstimate - Math.PI) : 0);
	const outsideDarts = $derived(totalDarts - insideDarts);
	const piDigits = $derived.by(() => {
		if (totalDarts === 0) return { matched: '', rest: '—' };
		const s = piEstimate.toFixed(5);
		let k = 0;
		while (k < s.length && s[k] === PI_STR[k]) k++;
		if (k === 2 && s[1] === '.') k = 1;
		return { matched: s.slice(0, k), rest: s.slice(k) };
	});

	// Convergence sparkline geometry (y-axis fixed around [2.6, 3.7] for steady visual comparison)
	const CHART_W = 540;
	const CHART_H = 112;
	const PAD_L = 34;
	const PAD_R = 12;
	const PAD_T = 10;
	const PAD_B = 20;
	const PLOT_W = CHART_W - PAD_L - PAD_R;
	const PLOT_H = CHART_H - PAD_T - PAD_B;
	const Y_MIN = 2.6;
	const Y_MAX = 3.7;

	function xPos(n: number, maxN: number): number {
		if (maxN <= 1) return PAD_L;
		return PAD_L + (n / maxN) * PLOT_W;
	}

	function yPos(val: number): number {
		const clamped = Math.max(Y_MIN, Math.min(Y_MAX, val));
		return PAD_T + ((Y_MAX - clamped) / (Y_MAX - Y_MIN)) * PLOT_H;
	}

	const maxN = $derived(history.length > 0 ? history[history.length - 1].n : 1);
	const estPath = $derived.by(() => {
		if (history.length < 2) return '';
		return history
			.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xPos(pt.n, maxN).toFixed(1)},${yPos(pt.est).toFixed(1)}`)
			.join(' ');
	});
</script>

<figure class="not-prose my-7 overflow-hidden rounded-lg border border-stone-200 bg-white">
	<!-- Canvas + telemetry -->
	<div class="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_13rem] sm:items-start">
		<div class="overflow-hidden rounded border border-stone-200 bg-stone-50">
			<canvas
				{@attach attachCanvas}
				class="block aspect-square w-full select-none"
			></canvas>
		</div>

		<div class="space-y-4 text-xs">
			<div class="rounded border border-stone-100 bg-stone-50 p-3">
				<div class="font-mono text-[10px] tracking-wider text-stone-400">
					π ESTIMATE
				</div>
				<div class="mt-0.5 font-mono text-2xl font-bold tracking-tight">
					<span class="text-emerald-700">{piDigits.matched}</span><span class="text-stone-900">{piDigits.rest}</span>
				</div>
				<div class="mt-1 flex items-center justify-between font-mono text-[10px] text-stone-500">
					<span>actual {PI_STR}</span>
					<span>err {totalDarts > 0 ? piError.toFixed(5) : '—'}</span>
				</div>
			</div>

			<div class="grid grid-cols-3 gap-2 rounded border border-stone-100 bg-stone-50/60 p-2.5 sm:grid-cols-1">
				<div>
					<div class="font-mono text-[10px] uppercase tracking-wider text-stone-400">Inside circle</div>
					<div class="font-mono text-sm font-bold text-[#1d4ed8]">{insideDarts.toLocaleString()}</div>
				</div>
				<div>
					<div class="font-mono text-[10px] uppercase tracking-wider text-stone-400">Outside</div>
					<div class="font-mono text-sm font-bold text-[#e3120b]">{outsideDarts.toLocaleString()}</div>
				</div>
				<div>
					<div class="font-mono text-[10px] uppercase tracking-wider text-stone-400">Total darts</div>
					<div class="font-mono text-sm font-bold text-stone-900">{totalDarts.toLocaleString()}</div>
				</div>
			</div>

			<label class="block">
				<span class="mb-1 flex justify-between text-stone-600">
					<span>Stream speed</span>
					<span class="font-mono text-stone-900">{speed}/frame</span>
				</span>
				<input
					type="range"
					min="5"
					max="300"
					step="5"
					bind:value={speed}
					class="w-full accent-stone-900"
				/>
			</label>

			<div class="rounded border border-stone-100 bg-stone-50/40 px-2.5 py-2 font-mono text-[10px] leading-relaxed text-stone-500">
				4 × (inside / total) → π
				{#if totalDarts > MAX_DRAWN}
					<div class="mt-1 text-stone-400">
						(canvas capped at {MAX_DRAWN.toLocaleString()} dots; counters keep all {totalDarts.toLocaleString()})
					</div>
				{/if}
			</div>
		</div>
	</div>

	<!-- Primary controls below the dartboard so mobile thumbs never obscure the canvas -->
	<div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50/80 px-4 py-2.5 text-xs">
		<div class="flex flex-wrap items-center gap-1.5">
			<button
				type="button"
				onclick={toggleRun}
				class="rounded px-3 py-1 font-medium transition-colors {running
					? 'bg-amber-600 text-white hover:bg-amber-700'
					: 'bg-stone-900 text-white hover:bg-stone-700'}"
			>
				{running ? 'Pause' : 'Throw darts'}
			</button>
			{#each [100, 1000, 10000] as batch (batch)}
				<button
					type="button"
					onclick={() => throwDarts(batch)}
					class="rounded border border-stone-300 bg-white px-2 py-1 font-mono text-[11px] text-stone-700 transition-colors hover:border-stone-500 hover:text-stone-900"
				>
					+{batch.toLocaleString()}
				</button>
			{/each}
			<button
				type="button"
				onclick={resetBoard}
				class="rounded border border-stone-200 bg-white px-2 py-1 text-[11px] text-stone-500 transition-colors hover:border-stone-400 hover:text-stone-900"
			>
				Reset
			</button>
		</div>

		<div class="flex flex-wrap items-center gap-1.5">
			<div class="flex items-center gap-0.5 rounded border border-stone-200 bg-white p-0.5">
				<button
					type="button"
					onclick={() => setSampler('random')}
					class="rounded px-2 py-0.5 transition-colors {sampler === 'random'
						? 'bg-stone-900 font-medium text-white'
						: 'text-stone-600 hover:text-stone-900'}"
				>
					Random
				</button>
				<button
					type="button"
					onclick={() => setSampler('halton')}
					class="rounded px-2 py-0.5 transition-colors {sampler === 'halton'
						? 'bg-stone-900 font-medium text-white'
						: 'text-stone-600 hover:text-stone-900'}"
				>
					Halton
				</button>
			</div>

			<div class="flex items-center gap-0.5 rounded border border-stone-200 bg-white p-0.5">
				<button
					type="button"
					onclick={() => setViewMode('full')}
					class="rounded px-2 py-0.5 transition-colors {viewMode === 'full'
						? 'bg-stone-900 font-medium text-white'
						: 'text-stone-600 hover:text-stone-900'}"
				>
					Full circle
				</button>
				<button
					type="button"
					onclick={() => setViewMode('quadrant')}
					class="rounded px-2 py-0.5 transition-colors {viewMode === 'quadrant'
						? 'bg-stone-900 font-medium text-white'
						: 'text-stone-600 hover:text-stone-900'}"
				>
					Quadrant
				</button>
			</div>
		</div>
	</div>

	<!-- Convergence sparkline -->
	<div class="border-t border-stone-100 px-4 py-3">
		<div class="mb-1 flex items-center justify-between font-mono text-[10px] text-stone-400">
			<span>CONVERGENCE OF π ESTIMATE</span>
			<span>{sampler === 'halton' ? 'quasi-random (Halton) ~ log(n)/n' : 'random ~ 1/√n'}</span>
		</div>
		<svg
			viewBox="0 0 {CHART_W} {CHART_H}"
			class="h-auto w-full overflow-visible"
			role="img"
			aria-label="Monte Carlo Pi estimate convergence chart"
		>
			{#each [2.8, 3.0, Math.PI, 3.4, 3.6] as tick (tick)}
				{@const y = yPos(tick)}
				{@const isPi = tick === Math.PI}
				<line
					x1={PAD_L}
					x2={CHART_W - PAD_R}
					y1={y}
					y2={y}
					stroke={isPi ? '#57534e' : '#e7e5e4'}
					stroke-dasharray={isPi ? '4 3' : undefined}
					stroke-width="1"
				/>
				{#if tick === 2.8 || isPi || tick === 3.6}
					<text
						x={PAD_L - 6}
						y={y + 3}
						text-anchor="end"
						class="{isPi ? 'fill-stone-700 font-semibold' : 'fill-stone-400'} text-[9px]"
					>
						{isPi ? 'π' : tick.toFixed(1)}
					</text>
				{/if}
			{/each}

			{#if estPath}
				<path d={estPath} fill="none" stroke="#1d4ed8" stroke-width="1.6" />
			{/if}

			<text x={PAD_L} y={CHART_H - 4} class="fill-stone-400 text-[9px]">0</text>
			<text x={CHART_W - PAD_R} y={CHART_H - 4} text-anchor="end" class="fill-stone-400 text-[9px]">
				{totalDarts.toLocaleString()} darts
			</text>
		</svg>
	</div>

	<figcaption class="border-t border-stone-100 bg-stone-50/70 px-4 py-2 text-[11px] text-stone-500">
		Green digits match <strong>3.14159</strong>. Toggle <strong>Random</strong> vs. <strong>Halton</strong> (low-discrepancy quasi-random) with the same number of darts to see random clumping vanish and the error drop sharply.
	</figcaption>
</figure>
