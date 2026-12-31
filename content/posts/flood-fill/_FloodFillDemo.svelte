<script lang="ts">
	import type { Attachment } from 'svelte/attachments';

	type GridSize = 32 | 64 | 128;
	type AlgoMode = 'bfs' | 'dfs';
	type ToolMode = 'fill' | 'draw';

	let gridSize = $state<GridSize>(64);
	let density = $state(0.52);
	let diagonal = $state(false);
	let algo = $state<AlgoMode>('bfs');
	let tool = $state<ToolMode>('fill');
	let multiColor = $state(true);
	let speed = $state(40); // cells per animation frame

	let regionCount = $state(0);
	let filledCells = $state(0);
	let largestRegion = $state(0);
	let maxDepth = $state(0);
	let percolates = $state(false);
	let activeMode = $state<'idle' | 'single' | 'sweep'>('idle');
	let running = $state(false);

	// Flat 1D typed arrays (index = y * size + x) instead of 2D arrays: faster to scan,
	// zero GC churn on redraw, and maps 1:1 onto canvas ImageData pixels.
	// Cell states: 0 = empty, 1 = unfilled land, >= 2 = filled region id.
	let grid = new Int32Array(64 * 64);
	let frontier = new Uint8Array(64 * 64);
	// Tracks distance from region seed; in DFS this mirrors the call-stack depth
	// Python's recursive flood_fill(x, y) would hit (default limit: 1,000 frames).
	let cellDepth = new Int32Array(64 * 64);
	let queue: number[] = [];
	let currentRegionId = 2;
	let currentRegionSize = 0;
	let sweepCursor = 0;
	let rafId = 0;
	let isDrawing = false;
	let drawVal = 1;
	let canvasEl: HTMLCanvasElement | null = null;

	const PALETTE: Array<[number, number, number]> = [
		[29, 78, 216],   // ink blue
		[227, 18, 11],   // economist crimson
		[217, 119, 6],   // warm amber
		[5, 150, 105],   // emerald
		[124, 58, 237],  // violet
		[219, 39, 119],  // pink
		[14, 116, 144],  // cyan-slate
		[180, 83, 9],    // ochre
		[79, 70, 229],   // indigo
		[22, 163, 74]    // green
	];

	function stopAnim() {
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		running = false;
	}

	// Site percolation check: multi-source DFS seeded with every land cell in row 0,
	// testing whether any connected path reaches the bottom row under the current
	// 4-way (p_c ≈ 0.593) or 8-way (p_c ≈ 0.407) neighborhood rule.
	function checkPercolation() {
		const size = gridSize;
		const visited = new Uint8Array(size * size);
		const stack: number[] = [];
		for (let x = 0; x < size; x++) {
			if (grid[x] !== 0) {
				visited[x] = 1;
				stack.push(x);
			}
		}
		const lastRowStart = (size - 1) * size;
		while (stack.length > 0) {
			const idx = stack.pop()!;
			if (idx >= lastRowStart) {
				percolates = true;
				return;
			}
			for (const nb of neighbors(idx)) {
				if (!visited[nb] && grid[nb] !== 0) {
					visited[nb] = 1;
					stack.push(nb);
				}
			}
		}
		percolates = false;
	}

	function resetStats(size = gridSize) {
		frontier = new Uint8Array(size * size);
		cellDepth = new Int32Array(size * size);
		queue = [];
		currentRegionId = 2;
		currentRegionSize = 0;
		sweepCursor = 0;
		regionCount = 0;
		filledCells = 0;
		largestRegion = 0;
		maxDepth = 0;
		activeMode = 'idle';
	}

	function generateGrid(size = gridSize, fillProb = density) {
		stopAnim();
		grid = new Int32Array(size * size);
		for (let i = 0; i < grid.length; i++) {
			grid[i] = Math.random() < fillProb ? 1 : 0;
		}
		resetStats(size);
		checkPercolation();
		drawCanvas();
	}

	// Single continuous 1-cell-wide corridor (~size²/2 cells): adversarial worst-case
	// for recursive DFS because every cell adds 1 frame without branching.
	function generateSpiral() {
		stopAnim();
		const size = gridSize;
		grid = new Int32Array(size * size);
		let left = 1;
		let right = size - 2;
		let top = 1;
		let bottom = size - 2;
		while (left <= right && top <= bottom) {
			for (let x = left; x <= right; x++) grid[top * size + x] = 1;
			for (let y = top; y <= bottom; y++) grid[y * size + right] = 1;
			if (bottom - top >= 2) {
				for (let x = right; x >= left; x--) grid[bottom * size + x] = 1;
			}
			if (right - left >= 2 && bottom - top >= 3) {
				for (let y = bottom; y >= top + 2; y--) grid[y * size + left] = 1;
				if (left + 1 <= right - 2) grid[(top + 2) * size + (left + 1)] = 1;
			}
			top += 2;
			right -= 2;
			bottom -= 2;
			left += 2;
		}
		resetStats(size);
		checkPercolation();
		drawCanvas();
	}

	function resetFills() {
		stopAnim();
		for (let i = 0; i < grid.length; i++) {
			if (grid[i] >= 2) grid[i] = 1;
		}
		resetStats(gridSize);
		drawCanvas();
	}

	function drawCanvas() {
		const c = canvasEl;
		if (!c) return;
		const size = gridSize;
		if (c.width !== size || c.height !== size) {
			c.width = size;
			c.height = size;
		}
		const ctx = c.getContext('2d');
		if (!ctx) return;
		const img = ctx.createImageData(size, size);
		const data = img.data;

		for (let i = 0; i < grid.length; i++) {
			const off = i * 4;
			const v = grid[i];
			if (frontier[i]) {
				// bright amber frontier highlight
				data[off] = 250;
				data[off + 1] = 204;
				data[off + 2] = 21;
			} else if (v === 0) {
				// off-white background
				data[off] = 250;
				data[off + 1] = 250;
				data[off + 2] = 249;
			} else if (v === 1) {
				// unfilled land (warm charcoal)
				data[off] = 68;
				data[off + 1] = 64;
				data[off + 2] = 60;
			} else {
				const rgb = multiColor ? PALETTE[(v - 2) % PALETTE.length] : PALETTE[0];
				data[off] = rgb[0];
				data[off + 1] = rgb[1];
				data[off + 2] = rgb[2];
			}
			data[off + 3] = 255;
		}
		ctx.putImageData(img, 0, 0);
	}

	function neighbors(idx: number): number[] {
		const size = gridSize;
		const x = idx % size;
		const y = Math.floor(idx / size);
		const out: number[] = [];
		if (x > 0) out.push(idx - 1);
		if (x < size - 1) out.push(idx + 1);
		if (y > 0) out.push(idx - size);
		if (y < size - 1) out.push(idx + size);
		if (diagonal) {
			if (x > 0 && y > 0) out.push(idx - size - 1);
			if (x < size - 1 && y > 0) out.push(idx - size + 1);
			if (x > 0 && y < size - 1) out.push(idx + size - 1);
			if (x < size - 1 && y < size - 1) out.push(idx + size + 1);
		}
		return out;
	}

	function seedRegionAt(idx: number) {
		const target = grid[idx];
		if (target !== 1) return false;
		currentRegionId++;
		currentRegionSize = 0;
		grid[idx] = currentRegionId;
		frontier[idx] = 1;
		cellDepth[idx] = 1;
		if (1 > maxDepth) maxDepth = 1;
		queue = [idx];
		regionCount++;
		filledCells++;
		currentRegionSize++;
		if (currentRegionSize > largestRegion) largestRegion = currentRegionSize;
		return true;
	}

	function stepTick() {
		const steps = Math.max(1, Math.round((speed * gridSize) / 32));
		let processed = 0;

		while (processed < steps) {
			if (queue.length === 0) {
				if (activeMode === 'sweep') {
					let found = false;
					while (sweepCursor < grid.length) {
						const idx = sweepCursor++;
						if (grid[idx] === 1) {
							seedRegionAt(idx);
							found = true;
							break;
						}
					}
					if (!found) {
						frontier.fill(0);
						drawCanvas();
						stopAnim();
						activeMode = 'idle';
						return;
					}
				} else {
					frontier.fill(0);
					drawCanvas();
					stopAnim();
					activeMode = 'idle';
					return;
				}
			}

			// The entire difference between BFS (concentric wave) and DFS (deep snake) is
			// popping from the front vs. back of the same explicit worklist. Using an explicit
			// array replaces the JS/Python call stack so huge regions never overflow.
			const idx = algo === 'bfs' ? queue.shift()! : queue.pop()!;
			frontier[idx] = 0;

			for (const nb of neighbors(idx)) {
				if (grid[nb] === 1) {
					// Mark visited *on enqueue*, not on pop — otherwise shared neighbors get
					// pushed repeatedly and blow up queue size exponentially on dense grids.
					grid[nb] = currentRegionId;
					frontier[nb] = 1;
					const d = cellDepth[idx] + 1;
					cellDepth[nb] = d;
					if (d > maxDepth) maxDepth = d;
					queue.push(nb);
					filledCells++;
					currentRegionSize++;
					if (currentRegionSize > largestRegion) largestRegion = currentRegionSize;
				}
			}
			processed++;
		}

		drawCanvas();
		if (running) {
			rafId = requestAnimationFrame(stepTick);
		}
	}

	function startSweep() {
		if (running && activeMode === 'sweep') {
			stopAnim();
			return;
		}
		if (activeMode !== 'sweep') {
			// If everything is already filled, reset fills first
			let hasUnfilled = false;
			for (let i = 0; i < grid.length; i++) {
				if (grid[i] === 1) {
					hasUnfilled = true;
					break;
				}
			}
			if (!hasUnfilled) resetFills();
			activeMode = 'sweep';
		}
		running = true;
		rafId = requestAnimationFrame(stepTick);
	}

	function cellFromPointer(e: PointerEvent): number | null {
		const c = canvasEl;
		if (!c) return null;
		const rect = c.getBoundingClientRect();
		const x = Math.floor(((e.clientX - rect.left) / rect.width) * gridSize);
		const y = Math.floor(((e.clientY - rect.top) / rect.height) * gridSize);
		if (x < 0 || x >= gridSize || y < 0 || y >= gridSize) return null;
		return y * gridSize + x;
	}

	function handlePointerDown(e: PointerEvent) {
		const idx = cellFromPointer(e);
		if (idx === null) return;

		if (tool === 'draw') {
			stopAnim();
			isDrawing = true;
			// Lock pointer so dragging off the canvas edge doesn't drop the draw stroke.
			(e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
			drawVal = grid[idx] === 0 ? 1 : 0;
			grid[idx] = drawVal;
			checkPercolation();
			drawCanvas();
			return;
		}

		// Bucket fill clicked region
		stopAnim();
		frontier.fill(0);
		if (grid[idx] >= 2) {
			// Re-fill an already filled region in a new color
			const oldVal = grid[idx];
			const nextId = ++currentRegionId;
			const stack = [idx];
			grid[idx] = nextId;
			while (stack.length > 0) {
				const cur = stack.pop()!;
				for (const nb of neighbors(cur)) {
					if (grid[nb] === oldVal) {
						grid[nb] = nextId;
						stack.push(nb);
					}
				}
			}
			drawCanvas();
			return;
		}
		if (seedRegionAt(idx)) {
			activeMode = 'single';
			running = true;
			rafId = requestAnimationFrame(stepTick);
		}
	}

	function handlePointerMove(e: PointerEvent) {
		if (!isDrawing || tool !== 'draw') return;
		const idx = cellFromPointer(e);
		if (idx === null) return;
		if (grid[idx] !== drawVal) {
			grid[idx] = drawVal;
			checkPercolation();
			drawCanvas();
		}
	}

	function handlePointerUp() {
		isDrawing = false;
	}

	function handleSizeChange(next: GridSize) {
		gridSize = next;
		generateGrid(next, density);
	}

	function handleDensityInput(e: Event) {
		const val = Number((e.currentTarget as HTMLInputElement).value);
		density = val;
		generateGrid(gridSize, val);
	}

	const attachCanvas: Attachment<HTMLCanvasElement> = (node) => {
		canvasEl = node;
		generateGrid(gridSize, density);
		// Pause rAF automatically when scrolled offscreen so background loops don't burn battery.
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries[0] && !entries[0].isIntersecting && running) stopAnim();
			},
			{ threshold: 0.05 }
		);
		observer.observe(node);
		return () => {
			observer.disconnect();
			stopAnim();
			if (canvasEl === node) canvasEl = null;
		};
	};
</script>

<figure class="not-prose my-7 overflow-hidden rounded-lg border border-stone-200 bg-white">
	<!-- Canvas + stats -->
	<div class="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_13rem] sm:items-start">
		<div class="overflow-hidden rounded border border-stone-200 bg-stone-50">
			<canvas
				{@attach attachCanvas}
				onpointerdown={handlePointerDown}
				onpointermove={handlePointerMove}
				onpointerup={handlePointerUp}
				onpointercancel={handlePointerUp}
				class="block aspect-square w-full select-none {tool === 'draw'
					? 'cursor-crosshair touch-none'
					: 'cursor-pointer'}"
				style="image-rendering: pixelated;"
			></canvas>
		</div>

		<div class="space-y-4 text-xs">
			<!-- Live counters -->
			<div class="grid grid-cols-2 gap-2 rounded border border-stone-100 bg-stone-50 p-2.5 sm:grid-cols-1">
				<div class="flex items-baseline justify-between gap-2 sm:block">
					<div class="font-mono text-[10px] uppercase tracking-wider text-stone-400">Regions</div>
					<div class="font-mono text-base font-bold text-stone-900">{regionCount.toLocaleString()}</div>
				</div>
				<div class="flex items-baseline justify-between gap-2 sm:block">
					<div class="font-mono text-[10px] uppercase tracking-wider text-stone-400">Largest</div>
					<div class="font-mono text-base font-bold text-stone-900">{largestRegion.toLocaleString()}</div>
				</div>
				<div class="flex items-baseline justify-between gap-2 sm:block">
					<div class="font-mono text-[10px] uppercase tracking-wider text-stone-400">Cells filled</div>
					<div class="font-mono text-base font-bold text-stone-900">{filledCells.toLocaleString()}</div>
				</div>
				<div class="flex items-baseline justify-between gap-2 sm:block">
					<div class="font-mono text-[10px] uppercase tracking-wider text-stone-400">
						{algo === 'dfs' ? 'Max stack depth' : 'Max wave depth'}
					</div>
					<div
						class="font-mono text-base font-bold {algo === 'dfs' && maxDepth >= 1000
							? 'text-[#e3120b]'
							: 'text-stone-900'}"
					>
						{maxDepth.toLocaleString()}
					</div>
					<!-- Reserve 1 line of height so controls below never jump when the warning appears -->
					<div class="min-h-[1rem] font-mono text-[10px] font-medium text-[#e3120b]">
						{algo === 'dfs' && maxDepth >= 1000 ? '> 1,000 Python recursion limit' : ''}
					</div>
				</div>
				<div class="col-span-2 flex items-center justify-between border-t border-stone-200/80 pt-2 sm:col-span-1">
					<span class="font-mono text-[10px] uppercase tracking-wider text-stone-400">Top ↔ Bottom</span>
					<span
						class="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold {percolates
							? 'bg-emerald-100 text-emerald-800'
							: 'bg-stone-200/70 text-stone-500'}"
					>
						{percolates ? 'Percolates ✓' : 'Blocked'}
					</span>
				</div>
			</div>

			<!-- Controls -->
			<div class="space-y-3">
				<div>
					<div class="mb-1 flex justify-between text-stone-600">
						<span>Grid size</span>
						<span class="font-mono text-stone-900">{gridSize}×{gridSize}</span>
					</div>
					<div class="grid grid-cols-3 gap-1">
						{#each [32, 64, 128] as sz (sz)}
							<button
								type="button"
								onclick={() => handleSizeChange(sz as GridSize)}
								class="rounded border py-1 font-mono text-[11px] transition-colors {gridSize === sz
									? 'border-stone-900 bg-stone-900 text-white'
									: 'border-stone-200 bg-white text-stone-600 hover:border-stone-400'}"
							>
								{sz}
							</button>
						{/each}
					</div>
				</div>

				<label class="block">
					<span class="mb-1 flex justify-between text-stone-600">
						<span>Fill density</span>
						<span class="font-mono text-stone-900">{Math.round(density * 100)}%</span>
					</span>
					<input
						type="range"
						min="0.30"
						max="0.72"
						step="0.01"
						value={density}
						oninput={handleDensityInput}
						class="w-full accent-stone-900"
					/>
					<span class="block font-mono text-[10px] text-stone-400">
						{diagonal ? '~41% = 8-way percolation threshold' : '~59% = 4-way percolation threshold'}
					</span>
				</label>

				<label class="block">
					<span class="mb-1 flex justify-between text-stone-600">
						<span>Speed</span>
						<span class="font-mono text-stone-900">{speed}×</span>
					</span>
					<input
						type="range"
						min="2"
						max="120"
						step="2"
						bind:value={speed}
						class="w-full accent-stone-900"
					/>
				</label>

				<div class="flex items-center justify-between gap-2 pt-0.5">
					<span class="text-stone-600">Traversal</span>
					<div class="flex rounded border border-stone-200 p-0.5">
						{#each [['bfs', 'BFS'], ['dfs', 'DFS']] as [k, label] (k)}
							<button
								type="button"
								onclick={() => (algo = k as AlgoMode)}
								class="rounded px-2 py-0.5 font-mono text-[11px] {algo === k
									? 'bg-stone-900 text-white'
									: 'text-stone-600 hover:text-stone-900'}"
							>
								{label}
							</button>
						{/each}
					</div>
				</div>

				<div class="space-y-1.5 pt-1 text-stone-600">
					<label class="flex items-center gap-2">
						<input
							type="checkbox"
							bind:checked={diagonal}
							onchange={() => checkPercolation()}
							class="accent-stone-900"
						/>
						<span>8-way (diagonals)</span>
					</label>
					<label class="flex items-center gap-2">
						<input
							type="checkbox"
							bind:checked={multiColor}
							onchange={() => drawCanvas()}
							class="accent-stone-900"
						/>
						<span>Distinct region colors</span>
					</label>
				</div>
			</div>
		</div>
	</div>

	<!-- Primary action bar below the visual so mobile thumbs don't cover the canvas -->
	<div class="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs">
		<div class="flex flex-wrap items-center gap-1.5">
			<button
				type="button"
				onclick={startSweep}
				class="rounded bg-stone-900 px-3 py-1 font-medium text-white transition-colors hover:bg-stone-700"
			>
				{running && activeMode === 'sweep' ? 'Pause sweep' : 'Sweep all regions'}
			</button>
			<button
				type="button"
				onclick={() => generateGrid()}
				class="rounded border border-stone-200 bg-white px-2.5 py-1 text-stone-700 hover:border-stone-400 hover:text-stone-950"
			>
				New grid
			</button>
			<button
				type="button"
				onclick={generateSpiral}
				class="rounded border border-stone-200 bg-white px-2.5 py-1 text-stone-700 hover:border-stone-400 hover:text-stone-950"
			>
				Spiral
			</button>
			<button
				type="button"
				onclick={resetFills}
				class="rounded border border-stone-200 bg-white px-2.5 py-1 text-stone-600 hover:border-stone-400 hover:text-stone-950"
			>
				Clear fill
			</button>
		</div>

		<div class="flex items-center gap-1 rounded border border-stone-200 bg-white p-0.5">
			<button
				type="button"
				onclick={() => (tool = 'fill')}
				class="rounded px-2 py-0.5 transition-colors {tool === 'fill'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Click to fill
			</button>
			<button
				type="button"
				onclick={() => (tool = 'draw')}
				class="rounded px-2 py-0.5 transition-colors {tool === 'draw'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Draw cells
			</button>
		</div>
	</div>

	<figcaption class="border-t border-stone-100 bg-stone-50/70 px-4 py-2 text-[11px] text-stone-500">
		Click any dark cell to bucket-fill its region, press <strong>Sweep all regions</strong>, or try <strong>Spiral</strong> in <strong>DFS</strong> mode to watch stack depth blow past Python's default 1,000 recursion limit. Nudge density across <strong>59%</strong> (or <strong>41%</strong> with 8-way) to trigger the <strong>Top ↔ Bottom</strong> percolation jump.
	</figcaption>
</figure>
