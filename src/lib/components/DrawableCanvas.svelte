<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import {
    supportsHtmlInCanvas,
    drawElementToContext,
    requestCanvasPaint,
    type CanvasDrawInfo,
    type DrawElementOptions,
  } from "#lib/html-in-canvas.ts";

  let {
    onDraw,
    drawables,
    class: className = "",
    style = "",
    ariaLabel = "Interactive canvas",
    supported = $bindable(false),
    onpointermove,
    onpointerdown,
    onpointerup,
    onpointerleave,
  }: {
    onDraw: (ctx: CanvasRenderingContext2D, info: CanvasDrawInfo) => void;
    drawables?: Snippet<[{ htmlInCanvas: boolean }]>;
    class?: string;
    style?: string;
    ariaLabel?: string;
    supported?: boolean;
    onpointermove?: (e: PointerEvent) => void;
    onpointerdown?: (e: PointerEvent) => void;
    onpointerup?: (e: PointerEvent) => void;
    onpointerleave?: (e: PointerEvent) => void;
  } = $props();

  const htmlInCanvas = supportsHtmlInCanvas();
  supported = htmlInCanvas;

  let hostEl: HTMLDivElement | undefined = $state();
  let canvasEl: HTMLCanvasElement | undefined = $state();
  let rafId = 0;

  function syncBackingStore(entry?: ResizeObserverEntry): boolean {
    if (!canvasEl) return false;
    const dpr = window.devicePixelRatio || 1;
    let pixelW: number;
    let pixelH: number;

    const dpc = entry?.devicePixelContentBoxSize;
    if (dpc && dpc.length > 0) {
      pixelW = Math.max(1, Math.round(dpc[0].inlineSize));
      pixelH = Math.max(1, Math.round(dpc[0].blockSize));
    } else {
      const rect = canvasEl.getBoundingClientRect();
      pixelW = Math.max(1, Math.round(rect.width * dpr));
      pixelH = Math.max(1, Math.round(rect.height * dpr));
    }

    if (canvasEl.width !== pixelW || canvasEl.height !== pixelH) {
      canvasEl.width = pixelW;
      canvasEl.height = pixelH;
      return true;
    }
    return false;
  }

  function paintFrame() {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext("2d");
    if (!ctx) return;

    const cssW = canvasEl.clientWidth || 1;
    const cssH = canvasEl.clientHeight || 1;
    const dpr = canvasEl.width / cssW || window.devicePixelRatio || 1;

    ctx.reset();
    ctx.scale(dpr, dpr);

    const drawElement = (
      el: HTMLElement | null | undefined,
      x: number,
      y: number,
      opts?: DrawElementOptions,
    ) => {
      if (!el) return;
      if (htmlInCanvas) {
        drawElementToContext(ctx, el, x, y, opts);
      } else {
        el.style.position = "absolute";
        el.style.left = "0px";
        el.style.top = "0px";
        el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
        el.style.opacity = opts?.opacity !== undefined ? String(opts.opacity) : "1";
      }
    };

    onDraw(ctx, {
      width: cssW,
      height: cssH,
      dpr,
      canvas: canvasEl,
      htmlInCanvas,
      drawElement,
    });
  }

  export function requestDraw() {
    if (!canvasEl) return;
    if (htmlInCanvas) {
      requestCanvasPaint(canvasEl);
    } else if (!rafId) {
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        paintFrame();
      });
    }
  }

  onMount(() => {
    if (!canvasEl) return;

    const onPaint = () => paintFrame();
    if (htmlInCanvas) {
      canvasEl.addEventListener("paint", onPaint);
    }

    syncBackingStore();

    const ro = new ResizeObserver((entries) => {
      syncBackingStore(entries[0]);
      requestDraw();
    });

    try {
      ro.observe(canvasEl, { box: "device-pixel-content-box" });
    } catch {
      ro.observe(canvasEl);
    }

    requestDraw();

    return () => {
      ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      if (htmlInCanvas && canvasEl) {
        canvasEl.removeEventListener("paint", onPaint);
      }
    };
  });
</script>

{#if htmlInCanvas}
  <div bind:this={hostEl} class="relative overflow-hidden {className}" {style}>
    <canvas
      bind:this={canvasEl}
      content="drawable"
      aria-label={ariaLabel}
      class="block w-full h-full"
      {onpointermove}
      {onpointerdown}
      {onpointerup}
      {onpointerleave}
    >
      {@render drawables?.({ htmlInCanvas: true })}
    </canvas>
  </div>
{:else}
  <div bind:this={hostEl} class="relative overflow-hidden {className}" {style}>
    <canvas
      bind:this={canvasEl}
      aria-label={ariaLabel}
      class="block w-full h-full"
      {onpointermove}
      {onpointerdown}
      {onpointerup}
      {onpointerleave}
    ></canvas>
    {#if drawables}
      <div class="pointer-events-none absolute inset-0 overflow-hidden [&_[drawable]]:pointer-events-auto">
        {@render drawables({ htmlInCanvas: false })}
      </div>
    {/if}
  </div>
{/if}
