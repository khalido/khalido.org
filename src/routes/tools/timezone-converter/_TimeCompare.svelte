<script lang="ts">
  import { onMount } from "svelte";
  import { Combobox } from "bits-ui";
  import DrawableCanvas from "#lib/components/DrawableCanvas.svelte";
  import type { CanvasDrawInfo } from "#lib/html-in-canvas.ts";

  let tz1 = $state(Intl.DateTimeFormat().resolvedOptions().timeZone);
  let tz2 = $state("Asia/Kolkata");
  let baseHour = $state(8);

  const allTimezones = Intl.supportedValuesOf("timeZone");

  const quickPairs = [
    { label: "Karachi", tz: "Asia/Karachi" },
    { label: "Kolkata", tz: "Asia/Kolkata" },
    { label: "London", tz: "Europe/London" },
    { label: "New York", tz: "America/New_York" },
    { label: "SF", tz: "America/Los_Angeles" },
    { label: "Tokyo", tz: "Asia/Tokyo" },
  ];

  let search1 = $state("");
  let search2 = $state("");
  let now = $state(new Date());

  // Interactive 24h sky scrubber state (hour index 0..23 relative to baseHour)
  let scrubPos = $state<number | null>(null); // fractional 0..24
  let isScrubbing = $state(false);
  let skyCanvas: DrawableCanvas | undefined = $state();
  let htmlInCanvasSupported = $state(false);
  let scrubCardEl: HTMLDivElement | undefined = $state();

  function filtered(query: string): string[] {
    const q = query.toLowerCase();
    if (!q) return allTimezones.slice(0, 20);
    return allTimezones.filter((tz) => tz.toLowerCase().includes(q)).slice(0, 20);
  }

  function friendlyName(tz: string): string {
    return tz.replace(/_/g, " ").replace(/\//g, " / ");
  }

  function shortCity(tz: string): string {
    return friendlyName(tz).split(" / ").pop() ?? tz;
  }

  function getOffset(tz: string): number {
    const str = now.toLocaleString("en-US", { timeZone: tz, timeZoneName: "shortOffset" });
    const match = str.match(/GMT([+-]\d+(?::\d+)?)/);
    if (!match) return 0;
    const [h, m] = match[1].split(":").map(Number);
    return h < 0 ? h - (m || 0) / 60 : h + (m || 0) / 60;
  }

  function currentHourIn(tz: string): number {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return h + m / 60;
  }

  function formatDiff(diff: number): string {
    const sign = diff >= 0 ? "+" : "";
    const h = Math.trunc(diff);
    const m = Math.abs(Math.round((diff - h) * 60));
    return m ? `${sign}${h}h ${m}m` : `${sign}${h}h`;
  }

  function fmt(h: number, m = 0): string {
    const hh = ((Math.floor(h) % 24) + 24) % 24;
    const mm = Math.round(m) % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }

  function fmtDecimal(hDec: number): string {
    const norm = ((hDec % 24) + 24) % 24;
    let h = Math.floor(norm);
    let m = Math.round((norm - h) * 60);
    if (m === 60) {
      h = (h + 1) % 24;
      m = 0;
    }
    return fmt(h, m);
  }

  const diff = $derived(getOffset(tz2) - getOffset(tz1));
  const nowH1 = $derived(currentHourIn(tz1));
  const nowOffsetFromBase = $derived(((nowH1 - baseHour) % 24 + 24) % 24);

  const rows = $derived.by(() => {
    const result = [];
    for (let i = 0; i < 24; i++) {
      const h1 = (baseHour + i) % 24;
      const h2Raw = h1 + diff;
      const h2 = ((h2Raw % 24) + 24) % 24;
      let h2Floor = Math.floor(h2);
      let m2 = Math.round((h2 - h2Floor) * 60);
      if (m2 === 60) {
        h2Floor = (h2Floor + 1) % 24;
        m2 = 0;
      }
      const dayOffset = Math.floor((baseHour + i + diff) / 24) - Math.floor((baseHour + diff) / 24);

      const awake1 = h1 >= 8 && h1 < 21;
      const awake2Hr = h2;
      const awake2 = awake2Hr >= 8 && awake2Hr < 21;
      const evening1 = h1 === 21 || h1 === 22;
      const evening2 = h2Floor === 21 || h2Floor === 22;
      const asleep1 = h1 >= 23 || h1 < 8;
      const asleep2 = awake2Hr >= 23 || awake2Hr < 8;
      const overlap = awake1 && awake2;
      const bothAsleep = asleep1 && asleep2;
      const isNow = Math.floor(nowH1) === h1;

      result.push({
        idx: i,
        h1,
        h2: h2Floor,
        m2,
        awake1,
        awake2,
        evening1,
        evening2,
        overlap,
        bothAsleep,
        isNow,
        dayLabel: dayOffset > 0 ? "+1d" : dayOffset < 0 ? "-1d" : "",
      });
    }
    return result;
  });

  const overlapCount = $derived(rows.filter((r) => r.overlap).length);
  const activeScrubOffset = $derived(scrubPos ?? nowOffsetFromBase);
  const activeRowIdx = $derived(Math.floor(activeScrubOffset) % 24);
  const scrubTime1 = $derived(((baseHour + activeScrubOffset) % 24 + 24) % 24);
  const scrubTime2 = $derived(((scrubTime1 + diff) % 24 + 24) % 24);

  function skyColorForHour(h: number): string {
    const hr = ((h % 24) + 24) % 24;
    if (hr >= 9 && hr < 17) return "#fde68a";     // bright day
    if (hr >= 8 && hr < 9) return "#fef08a";      // morning
    if (hr >= 17 && hr < 20) return "#fed7aa";    // late afternoon
    if (hr >= 20 && hr < 21) return "#fdba74";    // dusk
    if (hr >= 21 && hr < 23) return "#334155";    // evening
    if (hr >= 6 && hr < 8) return "#64748b";      // dawn
    return "#0f172a";                             // night
  }

  function drawSkyScrubber(ctx: CanvasRenderingContext2D, info: CanvasDrawInfo) {
    const { width, height, drawElement } = info;
    const padX = 14;
    const plotW = Math.max(40, width - padX * 2);
    const bar1Y = 48;
    const barH = 22;
    const gap = 8;
    const bar2Y = bar1Y + barH + gap;

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, width, height);

    // Draw smooth 24h sky strip for a given start hour
    const drawStrip = (y: number, startHour: number) => {
      const grad = ctx.createLinearGradient(padX, 0, padX + plotW, 0);
      for (let step = 0; step <= 48; step++) {
        const frac = step / 48;
        grad.addColorStop(frac, skyColorForHour(startHour + frac * 24));
      }
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(padX, y, plotW, barH, 5);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    };

    drawStrip(bar1Y, baseHour);
    drawStrip(bar2Y, baseHour + diff);

    // Highlight "both awake" overlap band connecting both strips
    const cellW = plotW / 24;
    for (const row of rows) {
      if (row.overlap) {
        const x = padX + row.idx * cellW;
        ctx.fillStyle = "rgba(234, 179, 8, 0.24)";
        ctx.fillRect(x, bar1Y - 3, cellW, barH * 2 + gap + 6);
      }
    }

    // Hour tick labels along bottom
    ctx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i < 24; i += 3) {
      const x = padX + (i + 0.5) * cellW;
      ctx.fillText(fmt((baseHour + i) % 24), x, bar2Y + barH + 6);
    }

    // Subtle city labels inside left edge of strips
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const drawStripLabel = (y: number, label: string, startH: number) => {
      const isLight = startH >= 8 && startH < 21;
      ctx.fillStyle = isLight ? "rgba(15, 23, 42, 0.72)" : "rgba(248, 250, 252, 0.85)";
      ctx.fillText(label, padX + 6, y + barH / 2);
    };
    drawStripLabel(bar1Y, shortCity(tz1), baseHour);
    drawStripLabel(bar2Y, shortCity(tz2), ((baseHour + diff) % 24 + 24) % 24);

    // Live "Now" marker
    const nowX = padX + (nowOffsetFromBase / 24) * plotW;
    ctx.save();
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(nowX, bar1Y - 5);
    ctx.lineTo(nowX, bar2Y + barH + 4);
    ctx.stroke();
    ctx.restore();

    // Active scrub cursor
    const curX = padX + (activeScrubOffset / 24) * plotW;
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(curX, bar1Y - 6);
    ctx.lineTo(curX, bar2Y + barH + 4);
    ctx.stroke();

    // Draw real HTML live clock card via HTML-in-Canvas (or DOM overlay fallback)
    if (scrubCardEl) {
      const cw = scrubCardEl.offsetWidth || 220;
      const cx = Math.max(padX, Math.min(padX + plotW - cw, curX - cw / 2));
      drawElement(scrubCardEl, cx, 8);
    }
  }

  function updateScrubFromPointer(e: PointerEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const padX = 14;
    const plotW = Math.max(1, rect.width - padX * 2);
    const frac = Math.max(0, Math.min(0.999, (e.clientX - rect.left - padX) / plotW));
    scrubPos = frac * 24;
    skyCanvas?.requestDraw();
  }

  function swapZones() {
    const prev = tz1;
    tz1 = tz2;
    tz2 = prev;
    search1 = "";
    search2 = "";
  }

  onMount(() => {
    const id = setInterval(() => {
      now = new Date();
      skyCanvas?.requestDraw();
    }, 30_000);
    return () => clearInterval(id);
  });

  $effect(() => {
    void tz1;
    void tz2;
    void baseHour;
    void scrubPos;
    void now;
    skyCanvas?.requestDraw();
  });
</script>

{#snippet tzList(search: string)}
  {@const matches = filtered(search)}
  {#each matches as tz (tz)}
    <Combobox.Item
      value={tz}
      label={friendlyName(tz)}
      class="px-2 py-1.5 text-[13px] rounded cursor-pointer data-[highlighted]:bg-gray-100"
    >
      {friendlyName(tz)}
    </Combobox.Item>
  {:else}
    <div class="px-2 py-1.5 text-[13px] text-gray-400">No matching timezone</div>
  {/each}
{/snippet}

<div class="max-w-xl space-y-4">
  <div class="flex flex-wrap items-end gap-2.5">
    <div class="flex flex-col gap-1">
      <label for="tz-from" class="text-[11px] font-semibold uppercase tracking-wide text-gray-500">From</label>
      {#key tz1}
        <Combobox.Root type="single" bind:value={tz1} onOpenChange={(o) => { if (o) search1 = ""; }}>
          <Combobox.Input
            id="tz-from"
            class="w-[195px] px-2.5 py-1.5 border border-gray-300 rounded-md text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            placeholder="Search timezone..."
            defaultValue={friendlyName(tz1)}
            oninput={(e) => (search1 = e.currentTarget.value)}
          />
          <Combobox.Portal>
            <Combobox.Content class="z-50 w-[240px] max-h-[220px] overflow-y-auto bg-white border border-gray-300 rounded-md shadow-lg p-1" sideOffset={4}>
              <Combobox.Viewport>
                {@render tzList(search1)}
              </Combobox.Viewport>
            </Combobox.Content>
          </Combobox.Portal>
        </Combobox.Root>
      {/key}
    </div>

    <button
      type="button"
      onclick={swapZones}
      title="Swap timezones"
      class="px-2.5 py-1.5 border border-gray-300 rounded-md text-sm text-gray-600 hover:bg-gray-50 transition-colors"
    >⇄</button>

    <div class="flex flex-col gap-1">
      <label for="tz-to" class="text-[11px] font-semibold uppercase tracking-wide text-gray-500">To</label>
      {#key tz2}
        <Combobox.Root type="single" bind:value={tz2} onOpenChange={(o) => { if (o) search2 = ""; }}>
          <Combobox.Input
            id="tz-to"
            class="w-[195px] px-2.5 py-1.5 border border-gray-300 rounded-md text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            placeholder="Search timezone..."
            defaultValue={friendlyName(tz2)}
            oninput={(e) => (search2 = e.currentTarget.value)}
          />
          <Combobox.Portal>
            <Combobox.Content class="z-50 w-[240px] max-h-[220px] overflow-y-auto bg-white border border-gray-300 rounded-md shadow-lg p-1" sideOffset={4}>
              <Combobox.Viewport>
                {@render tzList(search2)}
              </Combobox.Viewport>
            </Combobox.Content>
          </Combobox.Portal>
        </Combobox.Root>
      {/key}
    </div>

    <div class="flex flex-col gap-1">
      <label for="tz-start" class="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Start</label>
      <input
        id="tz-start"
        type="number"
        bind:value={baseHour}
        min="0"
        max="23"
        class="w-16 px-2 py-1.5 border border-gray-300 rounded-md text-sm font-mono"
      />
    </div>
  </div>

  <div class="flex flex-wrap items-center gap-1.5 text-xs">
    <span class="text-gray-400">Quick compare:</span>
    {#each quickPairs as p (p.tz)}
      <button
        type="button"
        onclick={() => {
          tz2 = p.tz;
          search2 = "";
        }}
        class="px-2 py-0.5 rounded-full border transition-colors
          {tz2 === p.tz
            ? 'bg-gray-800 text-white border-gray-800'
            : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
      >{p.label}</button>
    {/each}
  </div>

  <div class="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-700">
    <p>
      {shortCity(tz2)} is <strong>{formatDiff(diff)}</strong> from {shortCity(tz1)}
      <span class="text-gray-400">·</span>
      <span class="text-amber-700 font-medium">{overlapCount}h daytime overlap</span>
    </p>
    {#if scrubPos !== null}
      <button
        type="button"
        onclick={() => (scrubPos = null)}
        class="text-xs px-2 py-0.5 rounded border border-gray-200 text-gray-500 hover:bg-gray-50"
      >snap to now</button>
    {/if}
  </div>

  <!-- Interactive 24h Sky Overlap Scrubber (HTML-in-Canvas) -->
  <DrawableCanvas
    bind:this={skyCanvas}
    bind:supported={htmlInCanvasSupported}
    onDraw={drawSkyScrubber}
    onpointerdown={(e) => {
      isScrubbing = true;
      updateScrubFromPointer(e);
    }}
    onpointermove={(e) => {
      if (isScrubbing || e.pointerType === "mouse") updateScrubFromPointer(e);
    }}
    onpointerup={() => (isScrubbing = false)}
    onpointerleave={() => {
      isScrubbing = false;
      scrubPos = null;
    }}
    ariaLabel="Interactive 24 hour timezone sky overlap scrubber"
    class="rounded-lg border border-gray-200 cursor-ew-resize select-none"
    style="height: 124px;"
  >
    {#snippet drawables()}
      <div
        bind:this={scrubCardEl}
        drawable
        class="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white/95 border border-gray-300 shadow-2xs text-xs font-mono whitespace-nowrap"
      >
        <span class="font-semibold text-gray-900">{shortCity(tz1)} {fmtDecimal(scrubTime1)}</span>
        <span class="text-gray-300">→</span>
        <span class="font-semibold text-indigo-700">{shortCity(tz2)} {fmtDecimal(scrubTime2)}</span>
        {#if scrubPos === null}
          <span class="text-[10px] px-1 rounded bg-red-50 text-red-600">now</span>
        {/if}
      </div>
    {/snippet}
  </DrawableCanvas>

  <!-- Scannable 24-hour comparison table -->
  <div class="overflow-x-auto">
    <table class="tz-table">
      <thead>
        <tr>
          <th>{shortCity(tz1)}</th>
          <th></th>
          <th>{shortCity(tz2)}</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as row (row.idx)}
          <tr
            class:overlap={row.overlap}
            class:both-asleep={row.bothAsleep}
            class:scrub-active={row.idx === activeRowIdx}
            onmouseenter={() => (scrubPos = row.idx + 0.5)}
            onmouseleave={() => (scrubPos = null)}
          >
            <td class:sun={row.awake1} class:evening={row.evening1} class:night={!row.awake1 && !row.evening1}>
              {fmt(row.h1, 0)}
              {#if row.isNow}<span class="now-dot" title="Current hour">●</span>{/if}
            </td>
            <td class="tz-bar">
              <div class="bar-cell">
                <span class="bar" class:bar-sun={row.awake1} class:bar-evening={row.evening1} class:bar-night={!row.awake1 && !row.evening1}></span>
                <span class="bar" class:bar-sun={row.awake2} class:bar-evening={row.evening2} class:bar-night={!row.awake2 && !row.evening2}></span>
              </div>
            </td>
            <td class:sun={row.awake2} class:evening={row.evening2} class:night={!row.awake2 && !row.evening2}>
              {fmt(row.h2, row.m2)}
              {#if row.dayLabel}<span class="day-label">{row.dayLabel}</span>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
    <p class="flex items-center gap-2 flex-wrap">
      <span class="inline-block w-3 h-3 rounded-xs bg-[#fef08a] border border-amber-300"></span> Both awake
      <span class="inline-block w-3 h-3 rounded-xs bg-[#fef9c3] border border-amber-200"></span> Daytime (8am–9pm)
      <span class="inline-block w-3 h-3 rounded-xs bg-[#1e293b]"></span> Night
    </p>
    <span class="font-mono text-[11px] {htmlInCanvasSupported ? 'text-emerald-600' : 'text-gray-400'}">
      {htmlInCanvasSupported ? "HTML-in-Canvas" : "Canvas + DOM overlay"}
    </span>
  </div>
</div>

<style>
  .tz-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  .tz-table th {
    padding: 8px 12px;
    font-size: 13px;
    font-weight: 600;
    color: #374151;
    border-bottom: 2px solid #e5e7eb;
    text-align: left;
  }
  .tz-table td {
    padding: 4px 12px;
    color: #6b7280;
    border-bottom: 1px solid #f3f4f6;
  }
  td.sun {
    background: #fef9c3;
    color: #713f12;
  }
  td.evening {
    background: #334155;
    color: #cbd5e1;
  }
  td.night {
    background: #1e293b;
    color: #94a3b8;
  }
  .tz-table tr.overlap td.sun {
    background: #fef08a;
    color: #713f12;
    font-weight: 500;
  }
  .tz-table tr.both-asleep td.night {
    background: #0f172a;
    color: #64748b;
  }
  .tz-table tr.scrub-active td {
    box-shadow: inset 0 1px 0 #111827, inset 0 -1px 0 #111827;
  }
  .tz-bar {
    width: 40px;
    padding: 0 !important;
    background: transparent !important;
  }
  .bar-cell {
    display: flex;
    height: 100%;
    gap: 2px;
    justify-content: center;
    padding: 2px 0;
  }
  .bar {
    display: block;
    width: 6px;
    height: 100%;
    min-height: 18px;
    border-radius: 2px;
  }
  .bar-sun { background: #facc15; }
  .bar-evening { background: #64748b; }
  .bar-night { background: #334155; }
  tr.overlap .bar-sun { background: #eab308; }
  .day-label {
    font-size: 11px;
    color: inherit;
    opacity: 0.65;
    margin-left: 4px;
  }
  .now-dot {
    color: #ef4444;
    font-size: 9px;
    margin-left: 6px;
    vertical-align: middle;
  }
</style>
