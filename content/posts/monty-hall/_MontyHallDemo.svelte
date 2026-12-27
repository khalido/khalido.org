<script lang="ts">
	type GameMode = 'classic' | 'no-reveal';
	type DoorCount = 3 | 10 | 100;
	type RoundPhase = 'pick' | 'decide' | 'done';

	interface HistoryPoint {
		n: number;
		switchRate: number;
		stayRate: number;
	}

	let mode = $state<GameMode>('classic');
	let doorCount = $state<DoorCount>(3);

	// Interactive single-round state
	let prizeDoor = $state(0);
	let pickedDoor = $state<number | null>(null);
	let revealedDoors = $state<number[]>([]);
	let switchTargetDoor = $state<number | null>(null);
	let finalDoor = $state<number | null>(null);
	let phase = $state<RoundPhase>('pick');
	let didSwitch = $state<boolean | null>(null);
	let manualSwitchWins = $state(0);
	let manualSwitchGames = $state(0);
	let manualStayWins = $state(0);
	let manualStayGames = $state(0);

	// Bulk simulation state
	let totalGames = $state(0);
	let switchWins = $state(0);
	let stayWins = $state(0);
	let history = $state<HistoryPoint[]>([]);

	function randInt(max: number): number {
		return Math.floor(Math.random() * max);
	}

	function newRound() {
		prizeDoor = randInt(doorCount);
		pickedDoor = null;
		revealedDoors = [];
		switchTargetDoor = null;
		finalDoor = null;
		didSwitch = null;
		phase = 'pick';
	}

	function pickDoor(door: number) {
		if (phase !== 'pick') return;
		pickedDoor = door;

		if (mode === 'classic') {
			// Knowing host must avoid both your pick and the car:
			// - If you picked a goat ((n-1)/n of the time), the host is forced to leave the car closed.
			// - If you picked the car (1/n), the host leaves one random goat closed.
			// That asymmetry is why switching inherits the full (n-1)/n probability of the unpicked doors.
			const revealed: number[] = [];
			let keepClosed: number;
			if (door === prizeDoor) {
				// Pick uniformly from [0, n-1) skipping `door` without allocating a filtered array.
				let candidate = randInt(doorCount - 1);
				if (candidate >= door) candidate += 1;
				keepClosed = candidate;
			} else {
				keepClosed = prizeDoor;
			}
			for (let d = 0; d < doorCount; d++) {
				if (d !== door && d !== keepClosed) revealed.push(d);
			}
			revealedDoors = revealed;
			switchTargetDoor = keepClosed;
		} else {
			// No reveal: host reveals nothing; switching picks another random door
			revealedDoors = [];
			let candidate = randInt(doorCount - 1);
			if (candidate >= door) candidate += 1;
			switchTargetDoor = candidate;
		}

		phase = 'decide';
	}

	function resolveRound(shouldSwitch: boolean) {
		if (phase !== 'decide' || pickedDoor === null || switchTargetDoor === null) return;
		didSwitch = shouldSwitch;
		finalDoor = shouldSwitch ? switchTargetDoor : pickedDoor;
		const won = finalDoor === prizeDoor;
		if (shouldSwitch) {
			manualSwitchGames += 1;
			if (won) manualSwitchWins += 1;
		} else {
			manualStayGames += 1;
			if (won) manualStayWins += 1;
		}
		phase = 'done';
	}

	function runSimBatch(count: number) {
		const isClassic = mode === 'classic';
		const nDoors = doorCount;
		let sw = switchWins;
		let st = stayWins;
		let n = totalGames;

		const nextHistory = history.slice();
		// Record ~25 points per batch so the convergence chart stays smooth and light
		const stride = Math.max(1, Math.floor(count / 25));

		for (let i = 1; i <= count; i++) {
			const prize = randInt(nDoors);
			const guess = randInt(nDoors);

			// Stay wins iff initial guess == prize (1/n).
			if (guess === prize) st += 1;

			if (isClassic) {
				// Eliminating n-2 known goats leaves exactly one door; switching wins iff
				// your original pick was wrong (probability (n-1)/n) — no need to materialize the door list.
				if (guess !== prize) sw += 1;
			} else {
				// Without a reveal, switching just picks uniformly from the other n-1 doors (still 1/n).
				let alt = randInt(nDoors - 1);
				if (alt >= guess) alt += 1;
				if (alt === prize) sw += 1;
			}

			n += 1;
			if (i % stride === 0 || i === count) {
				nextHistory.push({
					n,
					switchRate: sw / n,
					stayRate: st / n
				});
			}
		}

		// Cap SVG polyline vertices (~120) so 100k+ simulated games don't bloat DOM path strings.
		if (nextHistory.length > 180) {
			const thinned: HistoryPoint[] = [];
			const step = nextHistory.length / 120;
			for (let idx = 0; idx < nextHistory.length - 1; idx += step) {
				thinned.push(nextHistory[Math.floor(idx)]);
			}
			thinned.push(nextHistory[nextHistory.length - 1]);
			history = thinned;
		} else {
			history = nextHistory;
		}

		switchWins = sw;
		stayWins = st;
		totalGames = n;
	}

	function resetSim(seedBatch = 0) {
		totalGames = 0;
		switchWins = 0;
		stayWins = 0;
		history = [];
		if (seedBatch > 0) runSimBatch(seedBatch);
	}

	function setMode(next: GameMode) {
		if (mode === next) return;
		mode = next;
		manualSwitchWins = 0;
		manualSwitchGames = 0;
		manualStayWins = 0;
		manualStayGames = 0;
		newRound();
		resetSim(1000);
	}

	function setDoorCount(next: DoorCount) {
		if (doorCount === next) return;
		doorCount = next;
		manualSwitchWins = 0;
		manualSwitchGames = 0;
		manualStayWins = 0;
		manualStayGames = 0;
		newRound();
		resetSim(1000);
	}

	// Initialize on component creation with a clean round + 1,000 simulated games
	newRound();
	runSimBatch(1000);

	const theorySwitch = $derived(mode === 'classic' ? (doorCount - 1) / doorCount : 1 / doorCount);
	const theoryStay = $derived(1 / doorCount);
	const switchPct = $derived(totalGames > 0 ? (switchWins / totalGames) * 100 : 0);
	const stayPct = $derived(totalGames > 0 ? (stayWins / totalGames) * 100 : 0);

	const revealedSet = $derived(new Set(revealedDoors));
	const roundWon = $derived(phase === 'done' && finalDoor === prizeDoor);

	// Convergence SVG geometry
	const CHART_W = 540;
	const CHART_H = 140;
	const PAD_L = 34;
	const PAD_R = 12;
	const PAD_T = 10;
	const PAD_B = 22;
	const PLOT_W = CHART_W - PAD_L - PAD_R;
	const PLOT_H = CHART_H - PAD_T - PAD_B;

	function xPos(n: number, maxN: number): number {
		if (maxN <= 1) return PAD_L;
		return PAD_L + (n / maxN) * PLOT_W;
	}

	function yPos(rate: number): number {
		return PAD_T + (1 - rate) * PLOT_H;
	}

	const maxN = $derived(history.length > 0 ? history[history.length - 1].n : 1);

	const switchPath = $derived.by(() => {
		if (history.length < 2) return '';
		return history
			.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xPos(pt.n, maxN).toFixed(1)},${yPos(pt.switchRate).toFixed(1)}`)
			.join(' ');
	});

	const stayPath = $derived.by(() => {
		if (history.length < 2) return '';
		return history
			.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xPos(pt.n, maxN).toFixed(1)},${yPos(pt.stayRate).toFixed(1)}`)
			.join(' ');
	});
</script>

<figure class="not-prose my-7 overflow-hidden rounded-lg border border-stone-200 bg-white">
	<!-- Top bar: Mode + Door count -->
	<div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-4 py-2.5 text-xs">
		<div class="flex items-center gap-1 rounded border border-stone-200 bg-white p-0.5">
			<button
				type="button"
				onclick={() => setMode('classic')}
				class="rounded px-2.5 py-1 transition-colors {mode === 'classic'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				Classic (goat revealed)
			</button>
			<button
				type="button"
				onclick={() => setMode('no-reveal')}
				class="rounded px-2.5 py-1 transition-colors {mode === 'no-reveal'
					? 'bg-stone-900 font-medium text-white'
					: 'text-stone-600 hover:text-stone-900'}"
			>
				No reveal
			</button>
		</div>

		<div class="flex items-center gap-1.5">
			<span class="text-stone-500">Doors</span>
			<div class="flex items-center gap-0.5 rounded border border-stone-200 bg-white p-0.5">
				{#each [3, 10, 100] as count (count)}
					<button
						type="button"
						onclick={() => setDoorCount(count as DoorCount)}
						class="rounded px-2 py-0.5 font-mono text-[11px] transition-colors {doorCount === count
							? 'bg-stone-900 font-medium text-white'
							: 'text-stone-600 hover:text-stone-900'}"
					>
						{count}
					</button>
				{/each}
			</div>
		</div>
	</div>

	<!-- Part 1: Play a round -->
	<div class="border-b border-stone-100 px-4 py-4">
		<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
			<div class="text-xs text-stone-700">
				{#if phase === 'pick'}
					<span class="font-medium text-stone-900">Play a round:</span> pick a door.
				{:else if phase === 'decide'}
					{#if mode === 'classic'}
						Host opens {doorCount === 3 ? `Door ${(revealedDoors[0] ?? 0) + 1}` : `${revealedDoors.length} goat doors`}.
						<span class="font-medium text-stone-900">Switch to Door {(switchTargetDoor ?? 0) + 1}</span> or stay on Door {(pickedDoor ?? 0) + 1}?
					{:else}
						Host reveals nothing.
						<span class="font-medium text-stone-900">Switch to another door</span> or stay on Door {(pickedDoor ?? 0) + 1}?
					{/if}
				{:else}
					<span class="font-semibold {roundWon ? 'text-emerald-700' : 'text-red-700'}">
						{roundWon ? 'You won the car!' : 'Goat!'}
					</span>
					<span class="text-stone-500">
						(Car was behind Door {prizeDoor + 1}; you {didSwitch ? 'switched' : 'stayed'}.)
					</span>
				{/if}
			</div>

			{#if phase === 'decide'}
				<div class="flex items-center gap-1.5 text-xs">
					<button
						type="button"
						onclick={() => resolveRound(true)}
						class="rounded bg-[#1d4ed8] px-3 py-1 font-medium text-white transition-colors hover:bg-[#1e40af]"
					>
						Switch{mode === 'classic' && switchTargetDoor !== null ? ` → #${switchTargetDoor + 1}` : ''}
					</button>
					<button
						type="button"
						onclick={() => resolveRound(false)}
						class="rounded border border-stone-300 bg-white px-3 py-1 font-medium text-stone-700 transition-colors hover:border-stone-500"
					>
						Stay #{(pickedDoor ?? 0) + 1}
					</button>
				</div>
			{:else if phase === 'done'}
				<button
					type="button"
					onclick={newRound}
					class="rounded bg-stone-900 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-stone-700"
				>
					Play again
				</button>
			{/if}
		</div>

		{#if doorCount === 3}
			<div class="grid grid-cols-3 gap-2.5">
				{#each [0, 1, 2] as d (d)}
					{@const isPicked = pickedDoor === d}
					{@const isRevealed = revealedSet.has(d)}
					{@const isTarget = phase === 'decide' && mode === 'classic' && switchTargetDoor === d}
					{@const isFinal = phase === 'done' && finalDoor === d}
					{@const showCar = phase === 'done' && d === prizeDoor}
					{@const showGoat = isRevealed || (phase === 'done' && d !== prizeDoor)}
					<button
						type="button"
						disabled={phase === 'done' || isRevealed}
						onclick={() => {
							if (phase === 'pick') pickDoor(d);
							else if (phase === 'decide') {
								if (d === pickedDoor) resolveRound(false);
								else if (mode === 'classic' && d === switchTargetDoor) resolveRound(true);
								else if (mode === 'no-reveal') {
									switchTargetDoor = d;
									resolveRound(true);
								}
							}
						}}
						class="relative flex h-24 flex-col items-center justify-center rounded-md border text-center transition-all
							{showCar
								? 'border-emerald-500 bg-emerald-50/70'
								: showGoat
									? 'border-stone-200 bg-stone-100/70 opacity-75'
									: isPicked
										? 'border-stone-900 bg-stone-50 ring-1 ring-stone-900/15'
										: isTarget
											? 'border-[#1d4ed8]/60 bg-blue-50/40 hover:border-[#1d4ed8]'
											: 'border-stone-200 bg-white hover:border-stone-400'}
							{phase === 'done' || isRevealed ? 'cursor-default' : 'cursor-pointer'}"
					>
						<span class="font-mono text-[11px] text-stone-400">Door {d + 1}</span>
						{#if showCar}
							<span class="mt-1 font-mono text-sm font-bold text-emerald-700">CAR</span>
						{:else if showGoat}
							<span class="mt-1 font-mono text-sm text-stone-500">GOAT</span>
						{:else}
							<span class="mt-1 font-mono text-lg font-semibold text-stone-300">?</span>
						{/if}

						{#if isFinal}
							<span class="mt-1 rounded bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] text-white">
								Final
							</span>
						{:else if isPicked}
							<span class="mt-1 rounded bg-stone-800 px-1.5 py-0.5 font-mono text-[10px] text-white">
								Your pick
							</span>
						{:else if isTarget}
							<span class="mt-1 rounded bg-[#1d4ed8] px-1.5 py-0.5 font-mono text-[10px] text-white">
								Switch?
							</span>
						{/if}
					</button>
				{/each}
			</div>
		{:else}
			<!-- 10-door or 100-door grid -->
			<div
				class="grid gap-1 {doorCount === 10 ? 'grid-cols-5 sm:grid-cols-10' : 'grid-cols-10 sm:grid-cols-20'}"
			>
				{#each Array.from({ length: doorCount }, (_, d) => d) as d (d)}
					{@const isPicked = pickedDoor === d}
					{@const isRevealed = revealedSet.has(d)}
					{@const isTarget = phase === 'decide' && mode === 'classic' && switchTargetDoor === d}
					{@const showCar = phase === 'done' && d === prizeDoor}
					<button
						type="button"
						disabled={phase === 'done' || isRevealed}
						title={`Door ${d + 1}`}
						onclick={() => {
							if (phase === 'pick') pickDoor(d);
							else if (phase === 'decide') {
								if (d === pickedDoor) resolveRound(false);
								else if (mode === 'classic' && d === switchTargetDoor) resolveRound(true);
								else if (mode === 'no-reveal') {
									switchTargetDoor = d;
									resolveRound(true);
								}
							}
						}}
						class="flex aspect-square items-center justify-center rounded border font-mono text-[10px] transition-colors
							{showCar
								? 'border-emerald-600 bg-emerald-600 font-bold text-white'
								: isRevealed
									? 'border-stone-100 bg-stone-100 text-stone-300'
									: isPicked
										? 'border-stone-900 bg-stone-900 font-bold text-white'
										: isTarget
											? 'border-[#1d4ed8] bg-[#1d4ed8] font-bold text-white'
											: 'border-stone-200 bg-white text-stone-500 hover:border-stone-400'}
							{phase === 'done' || isRevealed ? 'cursor-default' : 'cursor-pointer'}"
					>
						{#if showCar}
							★
						{:else if isRevealed}
							×
						{:else}
							{d + 1}
						{/if}
					</button>
				{/each}
			</div>
		{/if}

		{#if manualSwitchGames + manualStayGames > 0}
			<div class="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-stone-500">
				<span>Your rounds:</span>
				<span>Switch {manualSwitchWins}/{manualSwitchGames}</span>
				<span>Stay {manualStayWins}/{manualStayGames}</span>
			</div>
		{/if}
	</div>

	<!-- Part 2: Monte Carlo bulk simulation -->
	<div class="p-4">
		<div class="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
			<div class="flex flex-wrap items-center gap-1.5">
				<span class="mr-1 font-medium text-stone-700">Simulate:</span>
				{#each [10, 100, 1000, 10000] as batch (batch)}
					<button
						type="button"
						onclick={() => runSimBatch(batch)}
						class="rounded border border-stone-300 bg-white px-2 py-1 font-mono text-[11px] text-stone-700 transition-colors hover:border-stone-500 hover:text-stone-900"
					>
						+{batch.toLocaleString()}
					</button>
				{/each}
				<button
					type="button"
					onclick={() => resetSim(0)}
					class="rounded border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] text-stone-500 transition-colors hover:border-stone-400 hover:text-stone-800"
				>
					Reset
				</button>
			</div>

			<div class="font-mono text-[11px] text-stone-500">
				n = <span class="font-semibold text-stone-900">{totalGames.toLocaleString()}</span>
			</div>
		</div>

		<!-- Win rate bars -->
		<div class="mb-4 grid gap-3 sm:grid-cols-2">
			<div class="rounded border border-stone-100 bg-stone-50/80 p-3">
				<div class="flex items-baseline justify-between">
					<span class="font-mono text-[10px] uppercase tracking-wider text-stone-500">
						Switch win rate
					</span>
					<span class="font-mono text-[10px] text-stone-400">
						theory {(theorySwitch * 100).toFixed(1)}%
					</span>
				</div>
				<div class="mt-0.5 font-mono text-xl font-bold text-[#1d4ed8]">
					{totalGames > 0 ? `${switchPct.toFixed(2)}%` : '—'}
				</div>
				<div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
					<div
						class="h-full rounded-full bg-[#1d4ed8] transition-all duration-150"
						style="width: {Math.min(100, switchPct)}%"
					></div>
				</div>
			</div>

			<div class="rounded border border-stone-100 bg-stone-50/80 p-3">
				<div class="flex items-baseline justify-between">
					<span class="font-mono text-[10px] uppercase tracking-wider text-stone-500">
						Stay win rate
					</span>
					<span class="font-mono text-[10px] text-stone-400">
						theory {(theoryStay * 100).toFixed(1)}%
					</span>
				</div>
				<div class="mt-0.5 font-mono text-xl font-bold text-[#e3120b]">
					{totalGames > 0 ? `${stayPct.toFixed(2)}%` : '—'}
				</div>
				<div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
					<div
						class="h-full rounded-full bg-[#e3120b] transition-all duration-150"
						style="width: {Math.min(100, stayPct)}%"
					></div>
				</div>
			</div>
		</div>

		<!-- Convergence chart -->
		<div class="rounded border border-stone-100 bg-stone-50/40 p-2">
			<svg
				viewBox="0 0 {CHART_W} {CHART_H}"
				class="h-auto w-full overflow-visible"
				role="img"
				aria-label="Monty Hall win rate convergence chart"
			>
				<!-- Horizontal gridlines -->
				{#each [0, 0.3333, 0.5, 0.6667, 1] as tick (tick)}
					{@const y = yPos(tick)}
					<line
						x1={PAD_L}
						x2={CHART_W - PAD_R}
						y1={y}
						y2={y}
						stroke="#e7e5e4"
						stroke-width="1"
					/>
					{#if tick === 0 || tick === 0.5 || tick === 1}
						<text
							x={PAD_L - 6}
							y={y + 3}
							text-anchor="end"
							class="fill-stone-400 text-[9px]"
						>
							{Math.round(tick * 100)}%
						</text>
					{/if}
				{/each}

				<!-- Theoretical dashed lines -->
				<line
					x1={PAD_L}
					x2={CHART_W - PAD_R}
					y1={yPos(theorySwitch)}
					y2={yPos(theorySwitch)}
					stroke="#1d4ed8"
					stroke-opacity="0.35"
					stroke-dasharray="4 3"
					stroke-width="1"
				/>
				<line
					x1={PAD_L}
					x2={CHART_W - PAD_R}
					y1={yPos(theoryStay)}
					y2={yPos(theoryStay)}
					stroke="#e3120b"
					stroke-opacity="0.35"
					stroke-dasharray="4 3"
					stroke-width="1"
				/>

				{#if switchPath}
					<path d={switchPath} fill="none" stroke="#1d4ed8" stroke-width="1.75" />
				{/if}
				{#if stayPath}
					<path d={stayPath} fill="none" stroke="#e3120b" stroke-width="1.75" />
				{/if}

				<!-- Axis footer -->
				<text x={PAD_L} y={CHART_H - 4} class="fill-stone-400 text-[9px]">0</text>
				<text x={CHART_W - PAD_R} y={CHART_H - 4} text-anchor="end" class="fill-stone-400 text-[9px]">
					{totalGames.toLocaleString()} games
				</text>
			</svg>
		</div>
	</div>

	<figcaption class="border-t border-stone-100 bg-stone-50/70 px-4 py-2 text-[11px] text-stone-500">
		Try switching to <strong>100 doors</strong> in Classic mode: after your first pick, the host eliminates 98 goats — concentrating a <strong>99%</strong> chance onto the single remaining door. Toggle <strong>No reveal</strong> to see why the host's knowledge is the whole trick.
	</figcaption>
</figure>
