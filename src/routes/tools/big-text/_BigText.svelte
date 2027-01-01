<script lang="ts">
  import { Select, ToggleGroup } from "bits-ui";
  import { onMount } from "svelte";
  import { fly } from "svelte/transition";

  // Waltz Works Display (v0.92, SIL OFL 1.1) by Wes Oudshoorn — https://waltz.works/
  // Lazy-loaded via @font-face below ONLY when a Waltz font style is selected on this tool.

  interface Theme {
    id: string;
    name: string;
    fg: string;
    bg: string;
    caret: string;
  }

  interface FontOption {
    id: string;
    name: string;
    family: string;
    weight: number;
    lineHeight: number;
    letterSpacing: string;
    uppercase: boolean;
    variationSettings?: string;
    featureSettings?: string;
  }

  const themes: Theme[] = [
    { id: "paper",     name: "Paper",     fg: "#141513", bg: "#ffffff", caret: "#1d4ed8" },
    { id: "signal",    name: "Signal",    fg: "#141513", bg: "#ff602a", caret: "#f6f5ef" },
    { id: "steel",     name: "Steel",     fg: "#f6f5ef", bg: "#141513", caret: "#ff602a" },
    { id: "terminal",  name: "Terminal",  fg: "#33ff33", bg: "#0a0a0a", caret: "#33ff33" },
    { id: "dracula",   name: "Dracula",   fg: "#f8f8f2", bg: "#282a36", caret: "#bd93f9" },
    { id: "monokai",   name: "Monokai",   fg: "#f8f8f2", bg: "#272822", caret: "#f92672" },
    { id: "solarized", name: "Solarized", fg: "#657b83", bg: "#fdf6e3", caret: "#268bd2" },
    { id: "nord",      name: "Nord",      fg: "#eceff4", bg: "#2e3440", caret: "#88c0d0" },
  ];

  const fonts: FontOption[] = [
    {
      id: "sans",
      name: "System Sans",
      family: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      weight: 800,
      lineHeight: 1.18,
      letterSpacing: "-0.02em",
      uppercase: false,
    },
    {
      id: "waltz-poster",
      name: "Waltz Poster",
      family: '"Waltz Works", system-ui, sans-serif',
      weight: 750,
      lineHeight: 1.04,
      letterSpacing: "-0.015em",
      uppercase: true,
      variationSettings: '"wght" 750, "wdth" 100, "RNDS" 50, "HAND" 0, "XBAR" 0, "slnt" 0',
      featureSettings: '"cv09" 1',
    },
    {
      id: "waltz-beam",
      name: "Waltz Beam",
      family: '"Waltz Works", system-ui, sans-serif',
      weight: 780,
      lineHeight: 1.06,
      letterSpacing: "0.015em",
      uppercase: true,
      variationSettings: '"wght" 780, "wdth" 108, "RNDS" 40, "HAND" 35, "XBAR" 0, "slnt" 0',
      featureSettings: '"ss11" 1, "cv09" 1, "HSET" 1',
    },
    {
      id: "mono",
      name: "Paper Mono",
      family: '"Paper Mono", ui-monospace, monospace',
      weight: 700,
      lineHeight: 1.18,
      letterSpacing: "0em",
      uppercase: false,
    },
  ];

  type SizeMode = "uniform" | "maximize";
  type DisplayMode = "text" | "clock" | "countdown" | "date";

  let text = $state("");
  let themeId = $state("paper");
  let fontId = $state("sans");
  let sizeMode = $state<SizeMode>("uniform");
  let mode = $state<DisplayMode>("text");
  let hydrated = $state(false);

  // iOS Safari has no element-fullscreen API — fauxFullscreen fixes the
  // container to the viewport instead, so phones get a fullscreen too.
  let nativeFullscreen = $state(false);
  let fauxFullscreen = $state(false);
  const isFullscreen = $derived(nativeFullscreen || fauxFullscreen);

  let containerEl: HTMLDivElement | undefined = $state();
  let displayEl: HTMLDivElement | undefined = $state();
  let inputEl: HTMLTextAreaElement | undefined = $state();
  let statusMsg = $state("");
  let statusTimer: ReturnType<typeof setTimeout> | undefined;

  // Countdown supports either a clock time ("17:30") or quick duration presets (+5m/+15m/+25m)
  let countdownTarget = $state("");
  let countdownEndsAt = $state<number | null>(null);

  // Clock tick
  let now = $state(new Date());

  // Reused measurement canvas avoids allocating a DOM element on every keystroke
  let measureCtx: CanvasRenderingContext2D | null = null;
  function getMeasureCtx(): CanvasRenderingContext2D | null {
    if (!measureCtx) {
      const c = document.createElement("canvas");
      measureCtx = c.getContext("2d");
    }
    return measureCtx;
  }

  function flashStatus(msg: string) {
    statusMsg = msg;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusMsg = "";
    }, 1600);
  }

  // Keep the screen awake while displaying — fullscreen, or a running clock/countdown.
  // The lock auto-releases when the tab hides; visibilitychange below reacquires it.
  let wakeLock: WakeLockSentinel | null = null;
  async function acquireWakeLock() {
    if (!("wakeLock" in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request("screen");
    } catch {
      wakeLock = null;
    }
  }
  function releaseWakeLock() {
    wakeLock?.release().catch(() => {});
    wakeLock = null;
  }
  const wantsWakeLock = $derived(isFullscreen || mode === "clock" || mode === "countdown");
  $effect(() => {
    if (wantsWakeLock) void acquireWakeLock();
    else releaseWakeLock();
    return () => releaseWakeLock();
  });

  // Controls bar auto-hides in fullscreen after 3s of mouse/touch idle
  let controlsVisible = $state(true);
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  function bumpActivity() {
    controlsVisible = true;
    clearTimeout(idleTimer);
    if (isFullscreen) idleTimer = setTimeout(() => (controlsVisible = false), 3000);
  }
  $effect(() => {
    if (isFullscreen) {
      bumpActivity();
    } else {
      controlsVisible = true;
      clearTimeout(idleTimer);
    }
  });

  // Computed display layout
  let uniformSize = $state(200);
  let uniformLines = $state<string[]>([]);
  let maxLines = $state<{ text: string; size: number }[]>([]);

  const theme = $derived(themes.find((t) => t.id === themeId) ?? themes[0]);
  const font = $derived(fonts.find((f) => f.id === fontId) ?? fonts[0]);

  const countdownDone = $derived(
    mode === "countdown" && countdownEndsAt !== null && now.getTime() >= countdownEndsAt
  );

  // Display text for sizing — what fitText operates on
  const displayText = $derived.by(() => {
    switch (mode) {
      case "clock":
        return formatTime(now);
      case "date":
        return formatDate(now);
      case "countdown": {
        if (countdownEndsAt !== null) return formatRemainingMs(countdownEndsAt - now.getTime());
        if (!countdownTarget) return "";
        return formatCountdownToClock(now, countdownTarget);
      }
      default:
        return text;
    }
  });

  const hasContent = $derived(displayText.trim().length > 0);

  function formatTime(d: Date): string {
    const h = String(d.getHours()).padStart(2, "0");
    const m = String(d.getMinutes()).padStart(2, "0");
    const s = String(d.getSeconds()).padStart(2, "0");
    return `${h}:${m}\n${s}`;
  }

  function formatDate(d: Date): string {
    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    return `${months[d.getMonth()]} ${d.getDate()}`;
  }

  function formatRemainingMs(ms: number): string {
    const diff = Math.max(0, Math.ceil(ms / 1000));
    const hh = Math.floor(diff / 3600);
    const mm = Math.floor((diff % 3600) / 60);
    const ss = diff % 60;
    if (hh > 0) {
      return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}\n${String(ss).padStart(2, "0")}`;
    }
    return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  }

  function formatCountdownToClock(d: Date, target: string): string {
    const [h, m] = target.split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return "";
    const t = new Date(d);
    t.setHours(h, m, 0, 0);
    if (t <= d) t.setDate(t.getDate() + 1);
    const diff = Math.max(0, Math.floor((t.getTime() - d.getTime()) / 1000));
    const hh = Math.floor(diff / 3600);
    const mm = Math.floor((diff % 3600) / 60);
    const ss = diff % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}\n${String(ss).padStart(2, "0")}`;
  }

  function startPresetMinutes(minutes: number) {
    countdownTarget = "";
    countdownEndsAt = Date.now() + minutes * 60_000;
    now = new Date();
  }

  function handleTargetTimeInput(value: string) {
    countdownTarget = value;
    countdownEndsAt = null;
  }

  onMount(() => {
    // 1. Restore saved localStorage defaults
    try {
      const savedTheme = localStorage.getItem("bigtext-theme");
      if (savedTheme && themes.some((t) => t.id === savedTheme)) themeId = savedTheme;
      const savedFont = localStorage.getItem("bigtext-font");
      if (savedFont && fonts.some((f) => f.id === savedFont)) fontId = savedFont;
      const savedMode = localStorage.getItem("bigtext-sizemode");
      if (savedMode === "uniform" || savedMode === "maximize") sizeMode = savedMode;
      const savedDisplay = localStorage.getItem("bigtext-mode");
      if (savedDisplay === "clock" || savedDisplay === "countdown" || savedDisplay === "date") {
        mode = savedDisplay;
      }
      const savedTarget = localStorage.getItem("bigtext-countdown");
      if (savedTarget) countdownTarget = savedTarget;
    } catch {
      // ignore storage errors
    }

    // 2. URL params & hash override saved defaults so shared links render identically
    const params = new URLSearchParams(window.location.search);
    const urlTheme = params.get("theme");
    if (urlTheme && themes.some((t) => t.id === urlTheme)) themeId = urlTheme;
    const urlFont = params.get("font");
    if (urlFont && fonts.some((f) => f.id === urlFont)) fontId = urlFont;
    const urlSize = params.get("size");
    if (urlSize === "uniform" || urlSize === "maximize") sizeMode = urlSize;

    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (hash) {
      text = hash;
      mode = "text";
    }

    hydrated = true;

    const onFullscreenChange = () => {
      nativeFullscreen = !!document.fullscreenElement;
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);

    // Reacquire the wake lock when the tab becomes visible again (it auto-releases on hide)
    const onVisibility = () => {
      if (document.visibilityState === "visible" && wantsWakeLock) void acquireWakeLock();
    };
    document.addEventListener("visibilitychange", onVisibility);

    // 'f' toggles fullscreen — unless typing in an input (incl. the hidden text-mode textarea)
    const onKeydown = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.matches?.("input, textarea, select, [contenteditable]");
      if (e.key === "f" && !typing) {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === "Escape" && fauxFullscreen) {
        fauxFullscreen = false;
      }
    };
    document.addEventListener("keydown", onKeydown);

    const onWindowActivity = () => bumpActivity();
    window.addEventListener("mousemove", onWindowActivity, { passive: true });
    window.addEventListener("touchstart", onWindowActivity, { passive: true });

    const ro = new ResizeObserver(() => fitText());
    if (displayEl) ro.observe(displayEl);

    if (mode === "text") inputEl?.focus();

    return () => {
      ro.disconnect();
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("keydown", onKeydown);
      window.removeEventListener("mousemove", onWindowActivity);
      window.removeEventListener("touchstart", onWindowActivity);
      clearTimeout(idleTimer);
      clearTimeout(statusTimer);
      releaseWakeLock();
    };
  });

  // Persist user preferences only after initial hydration so saved settings aren't clobbered
  $effect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem("bigtext-theme", themeId);
      localStorage.setItem("bigtext-font", fontId);
      localStorage.setItem("bigtext-sizemode", sizeMode);
      localStorage.setItem("bigtext-mode", mode);
      localStorage.setItem("bigtext-countdown", countdownTarget);
    } catch {
      // ignore storage quota errors
    }
  });

  // Clock interval — tick every second for clock/countdown
  $effect(() => {
    if (mode === "clock" || mode === "countdown") {
      now = new Date();
      const id = setInterval(() => {
        now = new Date();
      }, 1000);
      return () => clearInterval(id);
    }
  });

  // Sync URL (text hash + non-default visual options so shared links match)
  $effect(() => {
    if (!hydrated || mode !== "text") return;
    const params = new URLSearchParams();
    if (fontId !== "sans") params.set("font", fontId);
    if (themeId !== "paper") params.set("theme", themeId);
    if (sizeMode !== "uniform") params.set("size", sizeMode);
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${text ? `#${encodeURIComponent(text)}` : ""}`;
    history.replaceState(null, "", nextUrl);
  });

  // Ensure lazy webfont (Waltz Works / Paper Mono) is loaded before measuring in canvas
  $effect(() => {
    const activeFont = font;
    if (activeFont.id === "sans" || !("fonts" in document)) return;
    let cancelled = false;
    void document.fonts.load(`${activeFont.weight} 64px ${activeFont.family}`).then(() => {
      if (!cancelled) fitText();
    });
    return () => {
      cancelled = true;
    };
  });

  // Refit whenever text, font, fullscreen, or sizeMode changes
  $effect(() => {
    void displayText;
    void isFullscreen;
    void sizeMode;
    void font;
    requestAnimationFrame(() => fitText());
  });

  function computeLayout(
    ctx: CanvasRenderingContext2D,
    rawText: string,
    maxW: number,
    maxH: number,
    activeFont: FontOption,
    activeSizeMode: SizeMode
  ): { uniformSize: number; uniformLines: string[]; maxLines: { text: string; size: number }[] } {
    const prepared = activeFont.uppercase ? rawText.toUpperCase() : rawText;
    const userLines = prepared.split("\n").filter((l) => l.trim() !== "");
    if (userLines.length === 0) {
      return { uniformSize: 200, uniformLines: [], maxLines: [] };
    }

    if (activeSizeMode === "maximize") {
      const perLineH = maxH / Math.max(userLines.length, 1);
      return {
        uniformSize: 200,
        uniformLines: [],
        maxLines: userLines.map((line) => ({
          text: line.trim(),
          size: Math.min(findMaxSize(ctx, line.trim(), maxW, perLineH, activeFont), 800),
        })),
      };
    }

    const words = userLines.length === 1 ? userLines[0].trim().split(/\s+/) : null;
    if (words && userLines.length === 1) {
      let bestLines: string[] = [userLines[0].trim()];
      let bestSize = 0;

      const splits = generateSplits(words, Math.min(3, words.length));
      const sizeByCount: { lines: string[]; size: number }[] = [];

      for (const split of splits) {
        const size = findMaxSizeMulti(ctx, split, maxW, maxH, activeFont);
        const n = split.length;
        const existing = sizeByCount.find((s) => s.lines.length === n);
        if (!existing || size > existing.size) {
          const idx = sizeByCount.findIndex((s) => s.lines.length === n);
          if (idx >= 0) sizeByCount[idx] = { lines: split, size };
          else sizeByCount.push({ lines: split, size });
        }
      }

      sizeByCount.sort((a, b) => a.lines.length - b.lines.length);
      if (sizeByCount.length > 0) {
        let chosen = sizeByCount[0];
        for (let i = 1; i < sizeByCount.length; i++) {
          if (sizeByCount[i].size > chosen.size * 1.45) chosen = sizeByCount[i];
        }
        bestLines = chosen.lines;
        bestSize = chosen.size;
      }

      return {
        uniformLines: bestLines,
        uniformSize: Math.min(bestSize || 100, 800),
        maxLines: [],
      };
    }

    const trimmed = userLines.map((l) => l.trim());
    const size = findMaxSizeMulti(ctx, trimmed, maxW, maxH, activeFont);
    return {
      uniformLines: trimmed,
      uniformSize: Math.min(size, 800),
      maxLines: [],
    };
  }

  function fitText() {
    if (!displayEl || !displayText.trim()) {
      uniformSize = 200;
      uniformLines = [];
      maxLines = [];
      return;
    }

    const w = displayEl.clientWidth - 48;
    const h = displayEl.clientHeight - 28;
    if (w <= 0 || h <= 0) return;

    const ctx = getMeasureCtx();
    if (!ctx) return;

    const res = computeLayout(ctx, displayText, w, h, font, sizeMode);
    uniformSize = res.uniformSize;
    uniformLines = res.uniformLines;
    maxLines = res.maxLines;
  }

  function generateSplits(words: string[], maxCount: number): string[][] {
    if (words.length === 0) return [[""]];
    if (words.length === 1 || maxCount === 1) return [[words.join(" ")]];

    const results: string[][] = [[words.join(" ")]];

    if (maxCount >= 2 && words.length >= 2) {
      for (let i = 1; i < words.length; i++) {
        results.push([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
      }
    }

    if (maxCount >= 3 && words.length >= 3) {
      for (let i = 1; i < words.length - 1; i++) {
        for (let j = i + 1; j < words.length; j++) {
          results.push([
            words.slice(0, i).join(" "),
            words.slice(i, j).join(" "),
            words.slice(j).join(" "),
          ]);
        }
      }
    }

    return results;
  }

  function measureLineWidth(ctx: CanvasRenderingContext2D, line: string, size: number, activeFont: FontOption): number {
    ctx.font = `${activeFont.weight} ${size}px ${activeFont.family}`;
    // Add slight breathing room for display fonts / positive tracking
    const trackingFactor = activeFont.id === "waltz-beam" ? 1.06 : 1.02;
    return ctx.measureText(line).width * trackingFactor;
  }

  function findMaxSize(
    ctx: CanvasRenderingContext2D,
    line: string,
    maxW: number,
    maxH: number,
    activeFont: FontOption
  ): number {
    let lo = 10;
    let hi = 800;
    const lh = activeFont.lineHeight + 0.06;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (mid * lh <= maxH && measureLineWidth(ctx, line, mid, activeFont) <= maxW) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  function findMaxSizeMulti(
    ctx: CanvasRenderingContext2D,
    lines: string[],
    maxW: number,
    maxH: number,
    activeFont: FontOption
  ): number {
    let lo = 10;
    let hi = 800;
    const lh = activeFont.lineHeight + 0.06;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      const totalH = lines.length * mid * lh;
      let fits = totalH <= maxH;
      if (fits) {
        for (const line of lines) {
          if (measureLineWidth(ctx, line, mid, activeFont) > maxW) {
            fits = false;
            break;
          }
        }
      }
      if (fits) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  async function exportPng() {
    if (!displayText.trim()) return;
    if (font.id !== "sans" && "fonts" in document) {
      await document.fonts.load(`${font.weight} 120px ${font.family}`).catch(() => {});
    }

    const W = 2400;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);

    const layout = computeLayout(ctx, displayText, W - 220, H - 180, font, sizeMode);
    const rows =
      sizeMode === "maximize"
        ? layout.maxLines
        : layout.uniformLines.map((line) => ({ text: line, size: layout.uniformSize }));

    const totalH = rows.reduce((sum, r) => sum + r.size * font.lineHeight, 0);
    let y = (H - totalH) / 2;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowH = row.size * font.lineHeight;
      ctx.font = `${font.weight} ${row.size}px ${font.family}`;
      ctx.fillStyle = isAccentLine(i) ? theme.caret : theme.fg;
      ctx.fillText(row.text, W / 2, y + rowH / 2);
      y += rowH;
    }

    const link = document.createElement("a");
    link.download = "big-text.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
    flashStatus("Saved PNG");
  }

  function toggleFullscreen() {
    if (!containerEl) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (containerEl.requestFullscreen) {
      void containerEl.requestFullscreen();
    } else {
      fauxFullscreen = !fauxFullscreen;
    }
  }

  // The textarea is invisible, so a click/tap would set the caret at whatever
  // position was under the pointer — snap to end-of-text where the fake caret sits.
  function snapCaretToEnd() {
    if (!inputEl) return;
    const end = inputEl.value.length;
    inputEl.setSelectionRange(end, end);
  }

  function copyUrl() {
    void navigator.clipboard.writeText(window.location.href).then(
      () => flashStatus("Link copied"),
      () => flashStatus("Copy failed")
    );
  }

  const isTimerMode = $derived(mode === "clock" || mode === "countdown");

  function isAccentLine(lineIndex: number): boolean {
    return (isTimerMode && lineIndex === 1) || countdownDone;
  }

  const fontInlineStyle = $derived(
    `font-family: ${font.family}; font-weight: ${font.weight}; line-height: ${font.lineHeight}; letter-spacing: ${font.letterSpacing};${
      font.uppercase ? " text-transform: uppercase;" : ""
    }${font.variationSettings ? ` font-variation-settings: ${font.variationSettings};` : ""}${
      font.featureSettings ? ` font-feature-settings: ${font.featureSettings};` : ""
    }`
  );

  const modeItems = [
    { value: "text", label: "Text" },
    { value: "clock", label: "Clock" },
    { value: "countdown", label: "Countdown" },
    { value: "date", label: "Date" },
  ];

  const modeLabel = $derived(modeItems.find((m) => m.value === mode)?.label ?? "Text");
</script>

<div
  bind:this={containerEl}
  class={[
    "flex flex-col",
    fauxFullscreen && "fixed inset-0 z-50",
    isFullscreen && !controlsVisible && "cursor-none"
  ]}
  style="height: {isFullscreen ? '100dvh' : 'calc(100dvh - 3.35rem)'}; background: {theme.bg};"
>
  <!-- Display area -->
  <div
    bind:this={displayEl}
    class={[
      "relative flex flex-1 items-center justify-center overflow-hidden transition-colors duration-200",
      mode === "text" && "cursor-text"
    ]}
    style="background: {theme.bg};"
  >
    {#if hasContent}
      <div
        class="relative z-10 select-none p-6 text-center pointer-events-none"
        style={fontInlineStyle}
      >
        {#if sizeMode === "maximize"}
          {#each maxLines as line, i (i)}
            <div
              class={["whitespace-nowrap", countdownDone && "animate-pulse"]}
              style="font-size: {line.size}px; color: {isAccentLine(i) ? theme.caret : theme.fg};"
            >
              {#if isTimerMode}
                {#each line.text.split("") as char, j (j)}
                  {#if char === ":"}
                    <span class="colon">:</span>
                  {:else}
                    <span class="digit-slot">
                      {#key char}
                        <span class="digit" in:fly={{ y: 20, duration: 100 }} out:fly={{ y: -20, duration: 100 }}>{char}</span>
                      {/key}
                    </span>
                  {/if}
                {/each}
              {:else}
                {line.text}
              {/if}
              {#if !isFullscreen && mode === "text" && i === maxLines.length - 1}<span class="caret" style="border-color: {theme.caret};"></span>{/if}
            </div>
          {/each}
        {:else}
          {#each uniformLines as line, i (i)}
            <div
              class={["whitespace-nowrap", countdownDone && "animate-pulse"]}
              style="font-size: {uniformSize}px; color: {isAccentLine(i) ? theme.caret : theme.fg};"
            >
              {#if isTimerMode}
                {#each line.split("") as char, j (j)}
                  {#if char === ":"}
                    <span class="colon">:</span>
                  {:else}
                    <span class="digit-slot">
                      {#key char}
                        <span class="digit" in:fly={{ y: 20, duration: 100 }} out:fly={{ y: -20, duration: 100 }}>{char}</span>
                      {/key}
                    </span>
                  {/if}
                {/each}
              {:else}
                {line}
              {/if}
              {#if !isFullscreen && mode === "text" && i === uniformLines.length - 1}<span class="caret" style="border-color: {theme.caret};"></span>{/if}
            </div>
          {/each}
        {/if}
      </div>
    {:else}
      <div class="pointer-events-none text-center" style="color: {theme.fg}; opacity: 0.28;">
        {#if mode === "countdown"}
          <p class="mb-2 text-3xl font-extrabold" style={fontInlineStyle}>Pick a timer below</p>
          <p class="font-mono text-xs">+5m, +15m, +25m or target time</p>
        {:else}
          <p class="mb-2 text-5xl font-extrabold" style={fontInlineStyle}>
            Big Text{#if mode === "text"}<span class="caret" style="border-color: {theme.caret};"></span>{/if}
          </p>
          <p class="font-mono text-xs">Tap anywhere and start typing</p>
        {/if}
      </div>
    {/if}

    {#if statusMsg}
      <div
        role="status"
        class="pointer-events-none absolute top-3 right-4 z-20 rounded px-2 py-0.5 font-mono text-xs"
        style="background: {theme.fg}15; color: {theme.fg};"
      >
        {statusMsg}
      </div>
    {/if}

    <!-- Invisible textarea covering the display so tapping anywhere focuses natively on mobile -->
    <textarea
      bind:this={inputEl}
      bind:value={text}
      class={[
        "absolute inset-0 resize-none text-base opacity-0",
        mode !== "text" && "pointer-events-none"
      ]}
      aria-label="Big text input"
      onfocus={snapCaretToEnd}
      onpointerup={() => requestAnimationFrame(snapCaretToEnd)}
    ></textarea>
  </div>

  <!-- Controls bar — fades out in fullscreen after 3s idle -->
  <div
    class={[
      "shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] font-mono text-xs transition-opacity duration-300",
      isFullscreen && !controlsVisible ? "pointer-events-none opacity-0" : "opacity-100"
    ]}
    style="{isFullscreen
      ? `background: ${theme.bg}; border-top: 1px solid ${theme.fg}20; color: ${theme.fg}95;`
      : 'background: #ffffff; border-top: 1px solid #e7e5e4; color: #57534e;'}"
  >
    <div class="flex flex-wrap items-center gap-1.5">
      <!-- Mode selector -->
      <Select.Root
        type="single"
        value={mode}
        onValueChange={(v) => { if (v) mode = v as DisplayMode; }}
      >
        <Select.Trigger
          class="min-h-10 rounded border px-2.5 py-1.5 transition-colors"
          style={isFullscreen
            ? `border-color: ${theme.fg}30; color: ${theme.fg};`
            : 'border-color: #d6d3d1; color: #44403c;'}
        >
          {modeLabel}
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            class="z-50 overflow-hidden rounded border border-stone-200 bg-white font-mono text-xs shadow-lg"
            sideOffset={4}
          >
            <Select.Viewport>
              {#each modeItems as m (m.value)}
                <Select.Item
                  value={m.value}
                  label={m.label}
                  class="cursor-pointer px-3 py-2.5 text-stone-700 hover:bg-stone-50 data-[highlighted]:bg-stone-50"
                >
                  {m.label}
                </Select.Item>
              {/each}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>

      <!-- Font selector -->
      <Select.Root
        type="single"
        value={fontId}
        onValueChange={(v) => { if (v) fontId = v; }}
      >
        <Select.Trigger
          class="min-h-10 rounded border px-2.5 py-1.5 transition-colors"
          style={isFullscreen
            ? `border-color: ${theme.fg}30; color: ${theme.fg};`
            : 'border-color: #d6d3d1; color: #44403c;'}
        >
          {font.name}
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            class="z-50 overflow-hidden rounded border border-stone-200 bg-white font-mono text-xs shadow-lg"
            sideOffset={4}
          >
            <Select.Viewport>
              {#each fonts as f (f.id)}
                <Select.Item
                  value={f.id}
                  label={f.name}
                  class="cursor-pointer px-3 py-2.5 text-stone-700 hover:bg-stone-50 data-[highlighted]:bg-stone-50"
                >
                  {#snippet children({ selected })}
                    <span class="flex items-center justify-between gap-3">
                      <span>{f.name}</span>
                      {#if selected}<span class="text-stone-400">✓</span>{/if}
                    </span>
                  {/snippet}
                </Select.Item>
              {/each}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>

      <!-- Theme selector -->
      <Select.Root
        type="single"
        value={themeId}
        onValueChange={(v) => { if (v) themeId = v; }}
      >
        <Select.Trigger
          class="min-h-10 rounded border px-2.5 py-1.5 transition-colors"
          style={isFullscreen
            ? `border-color: ${theme.fg}30; color: ${theme.fg};`
            : 'border-color: #d6d3d1; color: #44403c;'}
        >
          <span class="inline-flex items-center gap-1.5">
            <span
              class="h-2.5 w-2.5 rounded-full border border-stone-300/70"
              style="background: {theme.bg === '#ffffff' ? theme.fg : theme.bg};"
            ></span>
            <span>{theme.name}</span>
          </span>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            class="z-50 overflow-hidden rounded border border-stone-200 bg-white font-mono text-xs shadow-lg"
            sideOffset={4}
          >
            <Select.Viewport>
              {#each themes as t (t.id)}
                <Select.Item
                  value={t.id}
                  label={t.name}
                  class="cursor-pointer px-3 py-2.5 hover:bg-stone-50 data-[highlighted]:bg-stone-50"
                >
                  {#snippet children({ selected })}
                    <span class="flex items-center gap-2">
                      <span class="h-3 w-3 shrink-0 rounded-sm border border-stone-200" style="background: {t.bg};"></span>
                      <span class="h-2 w-2 shrink-0 rounded-full" style="background: {t.fg};"></span>
                      <span class="text-stone-700">{t.name}</span>
                      {#if selected}<span class="text-stone-400">✓</span>{/if}
                    </span>
                  {/snippet}
                </Select.Item>
              {/each}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>

      <!-- Countdown quick presets + clock target -->
      {#if mode === "countdown"}
        <div class="inline-flex items-center gap-1">
          {#each [5, 15, 25] as mins (mins)}
            <button
              type="button"
              onclick={() => startPresetMinutes(mins)}
              class="min-h-10 rounded border px-2 py-1.5 transition-colors hover:opacity-80"
              style="{isFullscreen
                ? `border-color: ${theme.fg}30; color: ${theme.fg};`
                : 'border-color: #d6d3d1; color: #44403c;'}"
            >
              +{mins}m
            </button>
          {/each}
          <input
            type="time"
            value={countdownTarget}
            oninput={(e) => handleTargetTimeInput((e.currentTarget as HTMLInputElement).value)}
            aria-label="Countdown target time"
            class="min-h-10 rounded border px-2 py-1.5"
            style="{isFullscreen
              ? `border-color: ${theme.fg}30; color: ${theme.fg}; background: transparent;`
              : 'border-color: #d6d3d1; color: #44403c;'}"
          />
        </div>
      {/if}

      <!-- Size mode toggle (text mode only) -->
      {#if mode === "text"}
        <ToggleGroup.Root
          type="single"
          value={sizeMode}
          onValueChange={(v) => { if (v) sizeMode = v as SizeMode; }}
          class="flex items-center overflow-hidden rounded border"
          style={isFullscreen ? `border-color: ${theme.fg}30;` : 'border-color: #d6d3d1;'}
        >
          <ToggleGroup.Item
            value="uniform"
            class="min-h-10 px-2.5 py-1.5 transition-colors data-[state=on]:bg-stone-900 data-[state=on]:text-white"
            title="All lines same size"
          >uniform</ToggleGroup.Item>
          <ToggleGroup.Item
            value="maximize"
            class="min-h-10 px-2.5 py-1.5 transition-colors data-[state=on]:bg-stone-900 data-[state=on]:text-white"
            title="Each line fills its space"
          >maximize</ToggleGroup.Item>
        </ToggleGroup.Root>
      {/if}
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      {#if hasContent}
        <button
          type="button"
          onclick={exportPng}
          class="min-h-10 rounded border px-2.5 py-1.5 transition-colors hover:opacity-80"
          style="{isFullscreen ? `border-color: ${theme.fg}30;` : 'border-color: #d6d3d1;'}"
          title="Download 2400×1350 PNG poster"
        >save png</button>
      {/if}
      {#if mode === "text" && text.trim()}
        <button
          type="button"
          onclick={copyUrl}
          class="min-h-10 rounded border px-2.5 py-1.5 transition-colors hover:opacity-80"
          style="{isFullscreen ? `border-color: ${theme.fg}30;` : 'border-color: #d6d3d1;'}"
        >copy link</button>
        <button
          type="button"
          onclick={() => { text = ""; inputEl?.focus(); }}
          class="min-h-10 rounded border px-2.5 py-1.5 transition-colors hover:opacity-80"
          style="{isFullscreen ? `border-color: ${theme.fg}30;` : 'border-color: #d6d3d1;'}"
        >clear</button>
      {/if}
      <button
        type="button"
        onclick={toggleFullscreen}
        class="min-h-10 rounded border px-2.5 py-1.5 transition-colors hover:opacity-80"
        style="{isFullscreen
          ? `border-color: ${theme.fg}30;`
          : 'border-color: #1c1917; background: #1c1917; color: #ffffff;'}"
        title="Fullscreen (press f)"
      >{isFullscreen ? "exit" : "fullscreen"}</button>
    </div>
  </div>
</div>

<style>
  @font-face {
    font-family: "Waltz Works";
    src: url("/fonts/WaltzWorks-Display-Latin.woff2") format("woff2");
    font-weight: 100 1000;
    font-stretch: 80% 125%;
    font-display: swap;
  }
  .caret {
    display: inline-block;
    width: 0;
    border-right: 0.06em solid;
    margin-left: 0.04em;
    animation: blink 1s step-end infinite;
    vertical-align: baseline;
    height: 0.75em;
  }
  @keyframes blink {
    50% { opacity: 0; }
  }
  .digit-slot {
    display: inline-block;
    position: relative;
    overflow: hidden;
    text-align: center;
    vertical-align: baseline;
    height: 1.1em;
    width: 0.7em;
  }
  .digit {
    display: block;
  }
  .colon {
    display: inline-block;
    width: 0.3em;
    text-align: center;
  }
</style>
