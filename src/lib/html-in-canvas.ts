/**
 * Feature detection and thin TypeScript helpers for Chrome 157+'s
 * HTML-in-Canvas API (`<canvas content="drawable">` + `drawElementImage`).
 *
 * Pre-155 Origin Trial builds used `layoutsubtree` and returned a DOMMatrix;
 * checking `c.content === "drawable"` + `drawElementImage` targets the shipped
 * Chrome/Edge 157+ spec exclusively.
 */

export interface DrawElementOptions {
  /** Keep existing hit-test z-order instead of moving element to top. */
  preserveHitTestOrder?: boolean;
  /** Optional target width in CSS pixels (2D drawElementImage dWidth). */
  width?: number;
  /** Optional target height in CSS pixels (2D drawElementImage dHeight). */
  height?: number;
  /** Optional fallback opacity when not using HTML-in-Canvas. */
  opacity?: number;
}

export interface CanvasDrawInfo {
  width: number;
  height: number;
  dpr: number;
  canvas: HTMLCanvasElement;
  /** True when native Chrome 157+ HTML-in-Canvas is active. */
  htmlInCanvas: boolean;
  /**
   * Paint a `drawable` HTML element into the 2D canvas at CSS coordinates (x, y).
   * Uses native `ctx.drawElementImage()` in Chrome 157+ and falls back to
   * positioning the element in the DOM overlay on Safari / Firefox / older Chrome.
   */
  drawElement: (
    el: HTMLElement | null | undefined,
    x: number,
    y: number,
    opts?: DrawElementOptions,
  ) => void;
}

let cachedSupport: boolean | null = null;

export function supportsHtmlInCanvas(): boolean {
  if (cachedSupport !== null) return cachedSupport;
  if (typeof document === "undefined" || typeof HTMLCanvasElement === "undefined") {
    return false;
  }
  try {
    const c = document.createElement("canvas");
    c.setAttribute("content", "drawable");
    cachedSupport =
      (c as unknown as { content?: string }).content === "drawable" &&
      typeof CanvasRenderingContext2D !== "undefined" &&
      "drawElementImage" in CanvasRenderingContext2D.prototype;
  } catch {
    cachedSupport = false;
  }
  return cachedSupport;
}

/** Call native `ctx.drawElementImage` with the Chrome 157+ signature. */
export function drawElementToContext(
  ctx: CanvasRenderingContext2D,
  el: HTMLElement,
  x: number,
  y: number,
  opts?: DrawElementOptions,
): void {
  const fn = (ctx as unknown as {
    drawElementImage?: (
      element: Element,
      dx: number,
      dy: number,
      dWidthOrOpts?: number | { preserveHitTestOrder?: boolean },
      dHeight?: number,
      opts?: { preserveHitTestOrder?: boolean },
    ) => void;
  }).drawElementImage;

  if (!fn) return;

  const nativeOpts = opts?.preserveHitTestOrder
    ? { preserveHitTestOrder: true }
    : undefined;

  if (opts?.width !== undefined && opts?.height !== undefined) {
    if (nativeOpts) fn.call(ctx, el, x, y, opts.width, opts.height, nativeOpts);
    else fn.call(ctx, el, x, y, opts.width, opts.height);
  } else if (nativeOpts) {
    fn.call(ctx, el, x, y, nativeOpts);
  } else {
    fn.call(ctx, el, x, y);
  }
}

export function requestCanvasPaint(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  const fn = (canvas as unknown as { requestPaint?: () => void }).requestPaint;
  if (typeof fn === "function") fn.call(canvas);
}
