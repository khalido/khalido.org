<script lang="ts">
  import { onMount } from "svelte";
  import { Combobox, ToggleGroup } from "bits-ui";
  import DrawableCanvas from "#lib/components/DrawableCanvas.svelte";
  import type { CanvasDrawInfo } from "#lib/html-in-canvas.ts";
  import {
    SYDNEY_CITY,
    WORLD_CITIES,
    findDstTransitions,
    generateCitySolarYear,
    type CitySpec,
    type SolarDay,
  } from "#lib/solar.ts";

  let now = $state(new Date());
  let canvasRef: DrawableCanvas | undefined = $state();
  let htmlInCanvasSupported = $state(false);

  // Interactive DST comparison mode: 1 = real DST, 0 = standard time year-round (no DST)
  let showDst = $state(true);
  let dstBlend = $state(1);
  let animRaf = 0;

  // Optional 1-city compare (off by default to keep Sydney view crisp)
  let compareCityId = $state<string>("");
  let citySearch = $state("");

  // Hover / scrub state
  let hoverIndex = $state<number | null>(null);
  let pinnedIndex = $state<number | null>(null);
  let isDragging = $state(false);

  // Drawable HTML card refs painted via drawElementImage in Chrome 157+
  let tooltipEl: HTMLDivElement | undefined = $state();
  let fallBackPillEl: HTMLDivElement | undefined = $state();
  let springFwdPillEl: HTMLDivElement | undefined = $state();
  let todayPillEl: HTMLDivElement | undefined = $state();
  let compareBadgeEl: HTMLDivElement | undefined = $state();

  const featuredCities = WORLD_CITIES.filter((c) => c.featured);

  const filteredCities = $derived.by(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return WORLD_CITIES;
    return WORLD_CITIES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.country.toLowerCase().includes(q),
    );
  });

  const compareCity = $derived<CitySpec | null>(
    WORLD_CITIES.find((c) => c.id === compareCityId) ?? null,
  );

  function dayOfYearOf(d: Date): number {
    const start = new Date(d.getFullYear(), 0, 1);
    return Math.floor((d.getTime() - start.getTime()) / 86_400_000);
  }

  function daysUntil(from: Date, to: Date): number {
    return Math.ceil((to.getTime() - from.getTime()) / 86_400_000);
  }

  function formatDate(d: Date): string {
    return d.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  function formatShortDate(d: Date): string {
    return d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" });
  }

  function timeLabel(h: number): string {
    const norm = ((h % 24) + 24) % 24;
    let hours = Math.floor(norm);
    let mins = Math.round((norm - hours) * 60);
    if (mins === 60) {
      hours = (hours + 1) % 24;
      mins = 0;
    }
    const ampm = hours >= 12 ? "pm" : "am";
    const h12 = hours > 12 ? hours - 12 : hours === 0 ? 12 : hours;
    return `${h12}:${String(mins).padStart(2, "0")}${ampm}`;
  }

  function formatDuration(hours: number): string {
    const clamped = Math.max(0, Math.min(24, hours));
    const h = Math.floor(clamped);
    const m = Math.round((clamped - h) * 60);
    return `${h}h ${m}m`;
  }

  function formatOffsetDiff(diffHours: number): string {
    const sign = diffHours >= 0 ? "+" : "";
    const h = Math.trunc(diffHours);
    const m = Math.abs(Math.round((diffHours - h) * 60));
    return m ? `${sign}${h}h ${m}m` : `${sign}${h}h`;
  }

  const year = $derived(now.getFullYear());
  const sydneyData = $derived(generateCitySolarYear(SYDNEY_CITY, year));
  const compareData = $derived(compareCity ? generateCitySolarYear(compareCity, year) : null);

  const sydneyTransitions = $derived(findDstTransitions(SYDNEY_CITY.tz, year));
  const compareTransitions = $derived(
    compareCity ? findDstTransitions(compareCity.tz, year) : [],
  );

  const fallBack = $derived(
    sydneyTransitions.find((t) => t.type === "back") ?? {
      date: new Date(year, 3, 5),
      dayOfYear: dayOfYearOf(new Date(year, 3, 5)),
      type: "back" as const,
    },
  );
  const springForward = $derived(
    sydneyTransitions.find((t) => t.type === "forward") ?? {
      date: new Date(year, 9, 4),
      dayOfYear: dayOfYearOf(new Date(year, 9, 4)),
      type: "forward" as const,
    },
  );

  const todayIdx = $derived(Math.min(sydneyData.length - 1, Math.max(0, dayOfYearOf(now))));
  const todaySydney = $derived(sydneyData[todayIdx]);
  const currentlyDST = $derived(todaySydney?.isDst ?? false);

  const nowHoursStd = $derived.by(() => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: SYDNEY_CITY.tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return h + m / 60 - (currentlyDST ? 1 : 0);
  });

  const nextChange = $derived.by(() => {
    if (now < fallBack.date) return { date: fallBack.date, type: "back" as const };
    if (now < springForward.date) return { date: springForward.date, type: "forward" as const };
    const nextYearBack = findDstTransitions(SYDNEY_CITY.tz, year + 1).find((t) => t.type === "back");
    return {
      date: nextYearBack?.date ?? new Date(year + 1, 3, 4),
      type: "back" as const,
    };
  });

  const daysToNext = $derived(daysUntil(now, nextChange.date));

  const inspectedIdx = $derived(hoverIndex ?? pinnedIndex);
  const inspectedSydney = $derived(inspectedIdx !== null ? sydneyData[inspectedIdx] ?? null : null);
  const inspectedCompare = $derived(
    inspectedIdx !== null && compareData ? compareData[inspectedIdx] ?? null : null,
  );

  function shiftOf(d: SolarDay): number {
    return d.isDst ? (d.offsetHours - d.stdOffsetHours) * dstBlend : 0;
  }

  function effectiveOffset(d: SolarDay): number {
    return d.stdOffsetHours + shiftOf(d);
  }

  // Smoothly animate dstBlend between 1 (real DST) and 0 (standard time all year)
  function animateDstBlend(target: number) {
    cancelAnimationFrame(animRaf);
    const start = dstBlend;
    const t0 = performance.now();
    const duration = 380;
    const step = (ts: number) => {
      const p = Math.min(1, (ts - t0) / duration);
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      dstBlend = start + (target - start) * eased;
      canvasRef?.requestDraw();
      if (p < 1) animRaf = requestAnimationFrame(step);
    };
    animRaf = requestAnimationFrame(step);
  }

  const PAD = { left: 58, right: 24, top: 46, bottom: 38 };

  // Expand Y range slightly when comparing high-latitude cities (London, Stockholm, Reykjavik)
  const yRange = $derived.by(() => {
    if (!compareData) return { min: 4, max: 21.5 };
    let lo = 4;
    let hi = 21.5;
    for (const d of compareData) {
      const s = d.offsetHours - d.stdOffsetHours;
      lo = Math.min(lo, Math.floor(d.sunrise) - 0.5);
      hi = Math.max(hi, Math.ceil(d.sunset + s) + 0.5);
    }
    return { min: Math.max(0, lo), max: Math.min(24, hi) };
  });

  function drawChart(ctx: CanvasRenderingContext2D, info: CanvasDrawInfo) {
    const { width, height, drawElement } = info;
    const plotW = Math.max(40, width - PAD.left - PAD.right);
    const plotH = Math.max(120, height - PAD.top - PAD.bottom);
    const n = sydneyData.length;
    const { min: Y_MIN, max: Y_MAX } = yRange;

    const xOf = (idx: number) => PAD.left + (idx / Math.max(1, n - 1)) * plotW;
    const yOf = (hour: number) => PAD.top + plotH - ((hour - Y_MIN) / (Y_MAX - Y_MIN)) * plotH;

    // Clean background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(PAD.left, PAD.top, plotW, plotH);

    // Horizontal hour grid lines + labels
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const startHour = Math.ceil(Y_MIN / 2) * 2;
    for (let h = startHour; h <= Y_MAX; h += 2) {
      const y = yOf(h);
      ctx.strokeStyle = h === 12 ? "rgba(148, 163, 184, 0.35)" : "rgba(226, 232, 240, 0.9)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD.left, y);
      ctx.lineTo(PAD.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = "#64748b";
      ctx.fillText(timeLabel(h), PAD.left - 8, y);
    }

    // Month tick lines + labels
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let m = 0; m < 12; m++) {
      const d = new Date(year, m, 1);
      const x = xOf(dayOfYearOf(d));
      ctx.strokeStyle = "rgba(226, 232, 240, 0.7)";
      ctx.beginPath();
      ctx.moveTo(x, PAD.top);
      ctx.lineTo(x, PAD.top + plotH);
      ctx.stroke();

      const midX = xOf(Math.min(n - 1, dayOfYearOf(new Date(year, m, 15))));
      ctx.fillStyle = "#64748b";
      ctx.fillText(months[m], midX, PAD.top + plotH + 10);
    }

    const fillBand = (
      series: SolarDay[],
      getLow: (d: SolarDay) => number,
      getHigh: (d: SolarDay) => number,
      fill: string | CanvasGradient,
    ) => {
      ctx.beginPath();
      for (let i = 0; i < series.length; i++) {
        const x = xOf(i);
        const y = yOf(getLow(series[i]));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = series.length - 1; i >= 0; i--) {
        ctx.lineTo(xOf(i), yOf(getHigh(series[i])));
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    const strokeSeries = (
      series: SolarDay[],
      getVal: (d: SolarDay) => number,
      color: string,
      lineWidth: number,
      dash: number[] = [],
    ) => {
      ctx.save();
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let i = 0; i < series.length; i++) {
        const x = xOf(i);
        const y = yOf(getVal(series[i]));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    };

    // Optional comparison city daylight silhouette (behind Sydney curves)
    if (compareData && compareCity) {
      fillBand(
        compareData,
        (d) => d.sunrise + shiftOf(d),
        (d) => d.sunset + shiftOf(d),
        "rgba(13, 148, 136, 0.09)",
      );
      strokeSeries(compareData, (d) => d.sunrise + shiftOf(d), "#0d9488", 2, [5, 4]);
      strokeSeries(compareData, (d) => d.sunset + shiftOf(d), "#0f766e", 2, [5, 4]);

      // Comparison city's own DST transition lines (subtle dashed teal)
      if (dstBlend > 0.05 && compareTransitions.length > 0) {
        ctx.save();
        ctx.globalAlpha = dstBlend * 0.7;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "#0d9488";
        ctx.lineWidth = 1.5;
        for (const t of compareTransitions) {
          const x = xOf(t.dayOfYear);
          ctx.beginPath();
          ctx.moveTo(x, PAD.top);
          ctx.lineTo(x, PAD.top + plotH);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Sydney civil twilight & daylight bands
    fillBand(sydneyData, (d) => d.twiStart + shiftOf(d), (d) => d.sunrise + shiftOf(d), "rgba(99, 102, 241, 0.11)");
    fillBand(sydneyData, (d) => d.sunset + shiftOf(d), (d) => d.twiEnd + shiftOf(d), "rgba(99, 102, 241, 0.11)");

    const dayGrad = ctx.createLinearGradient(0, yOf(20), 0, yOf(5));
    dayGrad.addColorStop(0, "rgba(167, 139, 250, 0.14)");
    dayGrad.addColorStop(0.28, "rgba(251, 191, 36, 0.22)");
    dayGrad.addColorStop(0.75, "rgba(253, 224, 71, 0.18)");
    dayGrad.addColorStop(1, "rgba(251, 146, 60, 0.18)");
    fillBand(sydneyData, (d) => d.sunrise + shiftOf(d), (d) => d.sunset + shiftOf(d), dayGrad);

    strokeSeries(sydneyData, (d) => d.twiStart + shiftOf(d), "rgba(129, 140, 248, 0.65)", 1, [3, 3]);
    strokeSeries(sydneyData, (d) => d.twiEnd + shiftOf(d), "rgba(129, 140, 248, 0.65)", 1, [3, 3]);
    strokeSeries(sydneyData, (d) => d.noon + shiftOf(d), "rgba(245, 158, 11, 0.72)", 1.5, [5, 4]);
    strokeSeries(sydneyData, (d) => d.sunrise + shiftOf(d), "#f97316", 2.5);
    strokeSeries(sydneyData, (d) => d.sunset + shiftOf(d), "#7c3aed", 2.5);

    // Inline curve labels
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "#7c3aed";
    ctx.fillText("Sydney Sunset", PAD.left + 8, yOf(sydneyData[12].sunset + shiftOf(sydneyData[12])) - 6);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#ea580c";
    ctx.fillText("Sydney Sunrise", xOf(145), yOf(sydneyData[145].sunrise + shiftOf(sydneyData[145])) + 8);

    if (compareData && compareCity) {
      ctx.font = "600 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "#0f766e";
      const midIdx = 172; // June solstice — maximally separated from Sydney!
      ctx.fillText(
        `${compareCity.name} sunset`,
        xOf(midIdx),
        yOf(compareData[midIdx].sunset + shiftOf(compareData[midIdx])) - 6,
      );
      ctx.textBaseline = "top";
      ctx.fillStyle = "#0d9488";
      ctx.fillText(
        `${compareCity.name} sunrise`,
        xOf(midIdx),
        yOf(compareData[midIdx].sunrise + shiftOf(compareData[midIdx])) + 6,
      );
    } else {
      ctx.font = "500 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#d97706";
      ctx.fillText("Solar noon", xOf(180), yOf(sydneyData[180].noon + shiftOf(sydneyData[180])) + 6);
    }

    // Sydney DST vertical transition lines
    if (dstBlend > 0.05) {
      ctx.save();
      ctx.globalAlpha = dstBlend;
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 2;
      for (const x of [xOf(fallBack.dayOfYear), xOf(springForward.dayOfYear)]) {
        ctx.beginPath();
        ctx.moveTo(x, PAD.top);
        ctx.lineTo(x, PAD.top + plotH);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Current Sydney time horizontal line
    const nowDisplayed = nowHoursStd + (currentlyDST ? dstBlend : 0);
    if (nowDisplayed >= Y_MIN && nowDisplayed <= Y_MAX) {
      const yNow = yOf(nowDisplayed);
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = "rgba(239, 68, 68, 0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD.left, yNow);
      ctx.lineTo(PAD.left + plotW, yNow);
      ctx.stroke();
      ctx.restore();

      ctx.font = "600 11px ui-monospace, monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "#ef4444";
      ctx.fillText(timeLabel(nowDisplayed), PAD.left + plotW - 4, yNow - 3);
    }

    // Today vertical line
    const xToday = xOf(todayIdx);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xToday, PAD.top);
    ctx.lineTo(xToday, PAD.top + plotH);
    ctx.stroke();
    ctx.restore();

    // Countdown bracket (wraps cleanly across Dec 31 -> Jan 1)
    const nextIdx = nextChange.type === "back" ? fallBack.dayOfYear : springForward.dayOfYear;
    const yBracket = PAD.top + plotH - 12;
    ctx.save();
    ctx.strokeStyle = "#94a3b8";
    ctx.fillStyle = "#64748b";
    ctx.lineWidth = 1.25;
    ctx.font = "600 11px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";

    if (nextIdx >= todayIdx) {
      const xEnd = xOf(nextIdx);
      ctx.beginPath();
      ctx.moveTo(xToday, yBracket);
      ctx.lineTo(xEnd, yBracket);
      ctx.stroke();
      ctx.fillText(`${daysToNext}d to clock change →`, (xToday + xEnd) / 2, yBracket - 4);
    } else {
      const xRight = PAD.left + plotW;
      const xLeft = PAD.left;
      const xEnd = xOf(nextIdx);
      ctx.beginPath();
      ctx.moveTo(xToday, yBracket);
      ctx.lineTo(xRight, yBracket);
      ctx.moveTo(xLeft, yBracket);
      ctx.lineTo(xEnd, yBracket);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(xEnd - 6, yBracket - 3.5);
      ctx.lineTo(xEnd, yBracket);
      ctx.lineTo(xEnd - 6, yBracket + 3.5);
      ctx.stroke();
      ctx.fillText(`${daysToNext}d (wraps into ${year + 1}) →`, (xLeft + xEnd) / 2, yBracket - 4);
    }
    ctx.restore();

    // Inspected day crosshair + dots
    if (inspectedIdx !== null && inspectedSydney) {
      const x = xOf(inspectedIdx);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, PAD.top);
      ctx.lineTo(x, PAD.top + plotH);
      ctx.stroke();

      const pts = [
        { y: yOf(inspectedSydney.sunrise + shiftOf(inspectedSydney)), color: "#f97316", r: 4.5 },
        { y: yOf(inspectedSydney.sunset + shiftOf(inspectedSydney)), color: "#7c3aed", r: 4.5 },
      ];
      if (inspectedCompare) {
        pts.push(
          { y: yOf(inspectedCompare.sunrise + shiftOf(inspectedCompare)), color: "#0d9488", r: 4 },
          { y: yOf(inspectedCompare.sunset + shiftOf(inspectedCompare)), color: "#0f766e", r: 4 },
        );
      }
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = p.color;
        ctx.stroke();
      }
    }

    // ---- Draw real HTML callout pills & tooltip via HTML-in-Canvas (with anti-collision) ----
    const clampX = (x: number, elW: number) =>
      Math.max(PAD.left + 4, Math.min(PAD.left + plotW - elW - 4, x));

    const placedBoxes: { x: number; y: number; w: number; h: number }[] = [];
    const overlaps = (
      a: { x: number; y: number; w: number; h: number },
      b: { x: number; y: number; w: number; h: number },
    ) => a.x < b.x + b.w + 8 && a.x + a.w + 8 > b.x && a.y < b.y + b.h + 4 && a.y + a.h + 4 > b.y;

    const placePill = (
      el: HTMLElement | undefined,
      anchorX: number,
      prefY: number,
      align: "start" | "center" | "end",
    ) => {
      if (!el) return;
      const w = el.offsetWidth || 130;
      const h = el.offsetHeight || 26;
      const rawX = align === "start" ? anchorX + 6 : align === "end" ? anchorX - w - 6 : anchorX - w / 2;
      const x = clampX(rawX, w);
      let y = prefY;
      for (const box of placedBoxes) {
        if (overlaps({ x, y, w, h }, box)) {
          y = box.y + box.h + 6;
        }
      }
      placedBoxes.push({ x, y, w, h });
      drawElement(el, x, y);
    };

    if (showDst || dstBlend > 0.1) {
      placePill(fallBackPillEl, xOf(fallBack.dayOfYear), 8, "start");
      placePill(springFwdPillEl, xOf(springForward.dayOfYear), 8, "start");
    }
    placePill(todayPillEl, xToday, 8, xToday > PAD.left + plotW * 0.72 ? "end" : "center");

    if (compareCity && compareBadgeEl) {
      const bw = compareBadgeEl.offsetWidth || 180;
      drawElement(compareBadgeEl, PAD.left + plotW - bw - 8, PAD.top + 8);
    }

    if (inspectedIdx !== null && inspectedSydney && tooltipEl) {
      const tw = tooltipEl.offsetWidth || (inspectedCompare ? 250 : 185);
      const th = tooltipEl.offsetHeight || 140;
      const hx = xOf(inspectedIdx);
      const preferRight = hx + 16 + tw < PAD.left + plotW;
      const tx = preferRight ? hx + 14 : Math.max(PAD.left + 6, hx - tw - 14);
      const ty = Math.max(PAD.top + 8, Math.min(PAD.top + plotH - th - 8, yOf(14.5)));
      drawElement(tooltipEl, tx, ty);
    }
  }

  function idxFromPointer(e: PointerEvent): number {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const plotW = Math.max(1, rect.width - PAD.left - PAD.right);
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left - PAD.left) / plotW));
    return Math.round(frac * (sydneyData.length - 1));
  }

  function handlePointerMove(e: PointerEvent) {
    hoverIndex = idxFromPointer(e);
    if (isDragging) pinnedIndex = hoverIndex;
    canvasRef?.requestDraw();
  }

  function handlePointerDown(e: PointerEvent) {
    isDragging = true;
    const idx = idxFromPointer(e);
    pinnedIndex = pinnedIndex === idx ? null : idx;
    hoverIndex = idx;
    canvasRef?.requestDraw();
  }

  function handlePointerUp() {
    isDragging = false;
  }

  function handlePointerLeave() {
    isDragging = false;
    hoverIndex = null;
    canvasRef?.requestDraw();
  }

  onMount(() => {
    const interval = setInterval(() => {
      now = new Date();
      canvasRef?.requestDraw();
    }, 60_000);
    return () => {
      clearInterval(interval);
      cancelAnimationFrame(animRaf);
    };
  });

  $effect(() => {
    void inspectedIdx;
    void showDst;
    void compareCityId;
    void now;
    canvasRef?.requestDraw();
  });
</script>

<div class="flex flex-col min-h-[580px]" style="height: calc(100dvh - 4rem);">
  <!-- Hero -->
  <div class="shrink-0 px-4 py-4 sm:px-6 sm:py-5 bg-white border-b border-gray-200 space-y-3">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p class="text-2xl sm:text-4xl font-extrabold text-gray-800 leading-tight">
          In {daysToNext} days you'll {nextChange.type === "back" ? "gain" : "lose"} an hour of sleep
        </p>
        <p class="text-lg sm:text-xl text-gray-500 mt-1">
          Clocks {nextChange.type === "forward" ? "spring forward" : "fall back"} on {formatDate(nextChange.date)}
        </p>
      </div>

      <div class="flex flex-col items-end gap-2">
        <div class="text-right">
          <p class="text-xs text-gray-400">Currently in Sydney</p>
          <p class="text-xl font-bold text-gray-800">
            {currentlyDST ? "AEDT" : "AEST"}
            <span class="text-gray-400 font-normal">{currentlyDST ? "(UTC+11)" : "(UTC+10)"}</span>
          </p>
        </div>

        <div class="flex items-center gap-2">
          <ToggleGroup.Root
            type="single"
            value={showDst ? "dst" : "nodst"}
            onValueChange={(v) => {
              if (!v) return;
              showDst = v === "dst";
              animateDstBlend(showDst ? 1 : 0);
            }}
            class="inline-flex border border-gray-300 rounded-md overflow-hidden text-xs bg-white"
          >
            <ToggleGroup.Item
              value="dst"
              class="px-2.5 py-1 font-medium transition-colors data-[state=on]:bg-amber-500 data-[state=on]:text-white text-gray-600"
            >With DST</ToggleGroup.Item>
            <ToggleGroup.Item
              value="nodst"
              class="px-2.5 py-1 font-medium transition-colors data-[state=on]:bg-gray-800 data-[state=on]:text-white text-gray-600"
            >No DST (Standard)</ToggleGroup.Item>
          </ToggleGroup.Root>
        </div>
      </div>
    </div>

    <!-- Optional 1-city compare bar -->
    <div class="flex flex-wrap items-center gap-2 pt-1 text-xs">
      <span class="text-gray-400 font-medium">Compare daylight:</span>
      {#each featuredCities as city (city.id)}
        <button
          type="button"
          onclick={() => (compareCityId = compareCityId === city.id ? "" : city.id)}
          class="px-2.5 py-1 rounded-full border transition-colors
            {compareCityId === city.id
              ? 'bg-teal-600 text-white border-teal-600 font-medium'
              : 'bg-white text-gray-600 border-gray-200 hover:border-teal-400 hover:text-teal-700'}"
        >{city.name}</button>
      {/each}

      <!-- Search any city -->
      {#key compareCityId}
        <Combobox.Root
          type="single"
          value={compareCityId}
          onValueChange={(v) => {
            compareCityId = v || "";
            citySearch = "";
          }}
        >
          <Combobox.Input
            class="w-36 px-2.5 py-1 border border-gray-200 rounded-full text-xs outline-none focus:border-teal-500 bg-gray-50 focus:bg-white"
            placeholder="Other city…"
            defaultValue={compareCity && !compareCity.featured ? compareCity.name : ""}
            oninput={(e) => (citySearch = e.currentTarget.value)}
          />
          <Combobox.Portal>
            <Combobox.Content
              class="z-50 w-52 max-h-56 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg p-1"
              sideOffset={4}
            >
              <Combobox.Viewport>
                {#each filteredCities as c (c.id)}
                  <Combobox.Item
                    value={c.id}
                    label={c.name}
                    class="px-2.5 py-1.5 text-xs rounded cursor-pointer flex justify-between items-baseline data-[highlighted]:bg-teal-50"
                  >
                    <span class="font-medium text-gray-800">{c.name}</span>
                    <span class="text-[11px] text-gray-400">{c.country}</span>
                  </Combobox.Item>
                {:else}
                  <div class="px-2.5 py-1.5 text-xs text-gray-400">No matching city</div>
                {/each}
              </Combobox.Viewport>
            </Combobox.Content>
          </Combobox.Portal>
        </Combobox.Root>
      {/key}

      {#if compareCity}
        <button
          type="button"
          onclick={() => (compareCityId = "")}
          class="px-2 py-1 text-gray-400 hover:text-gray-700"
          title="Clear comparison city"
        >× clear</button>
      {/if}

      {#if pinnedIndex !== null}
        <button
          type="button"
          onclick={() => {
            pinnedIndex = null;
            hoverIndex = null;
          }}
          class="ml-auto px-2 py-1 rounded border border-gray-200 text-gray-500 hover:bg-gray-50"
        >reset day</button>
      {/if}
    </div>
  </div>

  <!-- Interactive HTML-in-Canvas Daylight Chart -->
  <DrawableCanvas
    bind:this={canvasRef}
    bind:supported={htmlInCanvasSupported}
    onDraw={drawChart}
    onpointermove={handlePointerMove}
    onpointerdown={handlePointerDown}
    onpointerup={handlePointerUp}
    onpointerleave={handlePointerLeave}
    ariaLabel="Sydney sunrise, sunset, civil twilight, and daylight saving time across the year"
    class="flex-1 min-h-[320px] bg-white cursor-crosshair select-none"
  >
    {#snippet drawables()}
      {#if showDst || dstBlend > 0.1}
        <div
          bind:this={fallBackPillEl}
          drawable
          class="inline-flex w-fit items-baseline px-2 py-0.5 rounded bg-amber-50/95 border border-amber-300 text-[11px] leading-tight text-amber-900 shadow-2xs whitespace-nowrap"
        >
          <span class="font-bold">Fall back 1hr</span>
          <span class="text-amber-700 ml-1">{formatShortDate(fallBack.date)}</span>
        </div>

        <div
          bind:this={springFwdPillEl}
          drawable
          class="inline-flex w-fit items-baseline px-2 py-0.5 rounded bg-amber-50/95 border border-amber-300 text-[11px] leading-tight text-amber-900 shadow-2xs whitespace-nowrap"
        >
          <span class="font-bold">Spring forward 1hr</span>
          <span class="text-amber-700 ml-1">{formatShortDate(springForward.date)}</span>
        </div>
      {/if}

      <div
        bind:this={todayPillEl}
        drawable
        class="inline-flex w-fit items-baseline px-2 py-0.5 rounded bg-red-50/95 border border-red-300 text-[11px] leading-tight text-red-700 shadow-2xs whitespace-nowrap"
      >
        <span class="font-bold">Today</span>
        <span class="text-red-500 ml-1">{formatShortDate(now)}</span>
      </div>

      {#if compareCity && compareData}
        {@const todayCmp = compareData[todayIdx]}
        {@const gapToday = effectiveOffset(todayCmp) - effectiveOffset(todaySydney)}
        <div
          bind:this={compareBadgeEl}
          drawable
          class="inline-flex w-fit items-baseline px-2.5 py-1 rounded-md bg-teal-50/95 border border-teal-300 text-[11px] text-teal-900 shadow-2xs whitespace-nowrap"
        >
          <span class="font-bold">{compareCity.name}</span>
          <span class="text-teal-700 ml-1 font-mono">{formatOffsetDiff(gapToday)} today</span>
          <span class="text-teal-600 ml-1">· {compareTransitions.length > 0 ? "has DST" : "no DST"}</span>
        </div>
      {/if}

      {#if inspectedSydney}
        {@const sSyd = shiftOf(inspectedSydney)}
        {@const sydDaylight = inspectedSydney.sunset - inspectedSydney.sunrise}
        <div
          bind:this={tooltipEl}
          drawable
          class="{inspectedCompare ? 'w-64' : 'w-48'} rounded-lg bg-white/95 border border-gray-200 shadow-md p-2.5 text-xs text-gray-700 backdrop-blur-xs"
        >
          <div class="flex items-baseline justify-between border-b border-gray-100 pb-1 mb-1.5">
            <span class="font-bold text-gray-900">{formatShortDate(inspectedSydney.date)}</span>
            {#if inspectedCompare && compareCity}
              <span class="text-[10px] font-mono text-teal-700">
                {compareCity.name} {formatOffsetDiff(effectiveOffset(inspectedCompare) - effectiveOffset(inspectedSydney))}
              </span>
            {:else}
              <span class="text-[10px] font-mono text-gray-400">
                {inspectedSydney.isDst && showDst ? "AEDT" : "AEST"}
              </span>
            {/if}
          </div>

          {#if inspectedCompare && compareCity}
            {@const sCmp = shiftOf(inspectedCompare)}
            {@const cmpDaylight = inspectedCompare.sunset - inspectedCompare.sunrise}
            <div class="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums">
              <span></span>
              <span class="text-right font-sans font-semibold text-gray-800">Sydney</span>
              <span class="text-right font-sans font-semibold text-teal-700">{compareCity.name}</span>

              <span class="text-orange-600">Sunrise</span>
              <span class="text-right">{timeLabel(inspectedSydney.sunrise + sSyd)}</span>
              <span class="text-right text-teal-700">{timeLabel(inspectedCompare.sunrise + sCmp)}</span>

              <span class="text-violet-700">Sunset</span>
              <span class="text-right">{timeLabel(inspectedSydney.sunset + sSyd)}</span>
              <span class="text-right text-teal-700">{timeLabel(inspectedCompare.sunset + sCmp)}</span>

              <span class="text-gray-500 pt-1 border-t border-gray-100">Daylight</span>
              <span class="text-right font-semibold pt-1 border-t border-gray-100">{formatDuration(sydDaylight)}</span>
              <span class="text-right font-semibold text-teal-700 pt-1 border-t border-gray-100">{formatDuration(cmpDaylight)}</span>

              <span class="text-gray-400">DST</span>
              <span class="text-right text-gray-500">{inspectedSydney.isDst && showDst ? "on" : "off"}</span>
              <span class="text-right text-teal-600">{inspectedCompare.isDst && showDst ? "on" : "off"}</span>
            </div>
          {:else}
            <div class="font-mono text-[11px] space-y-0.5 tabular-nums">
              <div class="flex justify-between">
                <span class="text-indigo-500">Dawn</span>
                <span>{timeLabel(inspectedSydney.twiStart + sSyd)}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-orange-600 font-semibold">Sunrise</span>
                <span class="font-semibold">{timeLabel(inspectedSydney.sunrise + sSyd)}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-amber-600">Noon</span>
                <span>{timeLabel(inspectedSydney.noon + sSyd)}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-violet-700 font-semibold">Sunset</span>
                <span class="font-semibold">{timeLabel(inspectedSydney.sunset + sSyd)}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-indigo-500">Dusk</span>
                <span>{timeLabel(inspectedSydney.twiEnd + sSyd)}</span>
              </div>
              <div class="flex justify-between border-t border-gray-100 pt-1 mt-1 text-gray-500">
                <span>Daylight</span>
                <span class="font-semibold text-gray-800">{formatDuration(sydDaylight)}</span>
              </div>
            </div>
          {/if}
        </div>
      {/if}
    {/snippet}
  </DrawableCanvas>

  <!-- Footer -->
  <div class="shrink-0 px-4 py-2.5 sm:px-6 text-xs text-gray-400 bg-white border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
    <span>
      Local clock times computed via NOAA solar equations + browser IANA DST rules. QLD, WA, and NT don't do daylight saving — lucky them.
    </span>
    <span class="font-mono text-[11px] {htmlInCanvasSupported ? 'text-emerald-600' : 'text-gray-400'}">
      {htmlInCanvasSupported ? "HTML-in-Canvas" : "Canvas + DOM overlay"}
    </span>
  </div>
</div>
