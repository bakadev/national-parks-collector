"use client";

import { Minus, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { DESKTOP_QUERY } from "@/hooks/use-is-desktop";
import { IDENTITY, MAX_ZOOM, ZOOM_STEP, centreOn, panBy, zoomAt, type Box, type View } from "@/lib/map-zoom";
import { cn } from "@/lib/utils";

export type ZoomPaneHandle = {
  /** When zoomed, pans so `el` (a descendant) sits in the middle of the window. No-op at 1×. */
  reveal(el: HTMLElement): void;
};

type ZoomPaneProps = {
  /** Height / width of the scalable map inside the content (its padding is fixed). */
  aspect: number;
  contentClassName?: string;
  children: ReactNode;
  ref?: Ref<ZoomPaneHandle>;
};

/** Movement (px) under which a touch still counts as a tap. */
const TAP_SLOP = 10;
/** Two taps this close in time (ms) and space (px) are a double-tap. */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 30;

const isPhone = () => !(typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_QUERY).matches);

type Gesture =
  | { mode: "none" }
  | { mode: "pan"; x: number; y: number; travel: number; tap: boolean }
  | { mode: "pinch"; dist: number; x: number; y: number; from: View };

/**
 * Phone-only zoom for the map. The viewport is a fixed window (it keeps its 1× size); zooming
 * widens the content to `z × 100%` and offsets it, so percent-positioned pins spread apart while
 * keeping their size. Two fingers zoom, one finger pans when zoomed and scrolls the page at 1×.
 *
 * The content is moved with `left`/`top`, not a transform: a transform would make it a stacking
 * context and put the map's paper texture over the pins. The viewport clips with `overflow: clip`
 * so focusing a pin can never scroll it.
 */
export function ZoomPane({ aspect, contentClassName, children, ref }: ZoomPaneProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(IDENTITY);
  // The viewport's 1× height, held while zoomed.
  const [lockedHeight, setLockedHeight] = useState(0);
  const viewRef = useRef<View>(IDENTITY);
  const boxRef = useRef<Box>({ w: 0, h: 0, aspect });
  const gesture = useRef<Gesture>({ mode: "none" });
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);

  const commit = useCallback((next: View) => {
    viewRef.current = next;
    setView(next);
    setLockedHeight(boxRef.current.h);
  }, []);

  /** Applies a change to the view. The box is (re)measured whenever the map is at 1×. */
  const apply = useCallback(
    (change: (view: View, box: Box) => View) => {
      const el = viewportRef.current;
      if (!el) return;
      if (viewRef.current.z === 1) {
        const r = el.getBoundingClientRect();
        boxRef.current = { w: r.width, h: r.height, aspect };
      }
      if (boxRef.current.w <= 0) return;
      commit(change(viewRef.current, boxRef.current));
    },
    [aspect, commit],
  );

  const reveal = useCallback(
    (el: HTMLElement) => {
      const content = contentRef.current;
      if (!content || viewRef.current.z === 1) return;
      const c = content.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (c.width <= 0 || c.height <= 0) return;
      const fx = (r.left + r.width / 2 - c.left) / c.width;
      const fy = (r.top + r.height / 2 - c.top) / c.height;
      apply((v, box) => centreOn(v, fx, fy, box));
    },
    [apply],
  );

  useImperativeHandle(ref, () => ({ reveal }), [reveal]);

  // Touch gestures. Native listeners: `touchmove` has to be non-passive to prevent the page zoom.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const points = (e: TouchEvent) => {
      const r = el.getBoundingClientRect();
      return Array.from(e.touches, (t) => ({ x: t.clientX - r.left, y: t.clientY - r.top }));
    };
    const onChrome = (target: EventTarget | null, selector: string) =>
      target instanceof Element && target.closest(selector) !== null;

    const start = (e: TouchEvent) => {
      if (!isPhone() || onChrome(e.target, "[data-zoom-controls]")) {
        gesture.current = { mode: "none" };
        return;
      }
      const p = points(e);
      if (p.length >= 2) {
        gesture.current = {
          mode: "pinch",
          dist: Math.max(1, Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y)),
          x: (p[0].x + p[1].x) / 2,
          y: (p[0].y + p[1].y) / 2,
          from: viewRef.current,
        };
        // Measure now, while still at 1×, so the first move has a box to work with.
        apply((v) => v);
      } else if (p.length === 1) {
        gesture.current = { mode: "pan", x: p[0].x, y: p[0].y, travel: 0, tap: !onChrome(e.target, "[data-pin]") };
      }
    };

    const move = (e: TouchEvent) => {
      const g = gesture.current;
      const p = points(e);
      if (g.mode === "pinch" && p.length >= 2) {
        if (e.cancelable) e.preventDefault();
        const dist = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
        const mx = (p[0].x + p[1].x) / 2;
        const my = (p[0].y + p[1].y) / 2;
        apply((_, box) => panBy(zoomAt(g.from, (g.from.z * dist) / g.dist, g.x, g.y, box), mx - g.x, my - g.y, box));
      } else if (g.mode === "pan" && p.length === 1) {
        const dx = p[0].x - g.x;
        const dy = p[0].y - g.y;
        gesture.current = { ...g, x: p[0].x, y: p[0].y, travel: g.travel + Math.hypot(dx, dy) };
        // At 1× a one-finger drag is the page's scroll.
        if (viewRef.current.z === 1) return;
        if (e.cancelable) e.preventDefault();
        apply((v, box) => panBy(v, dx, dy, box));
      }
    };

    const end = (e: TouchEvent) => {
      const g = gesture.current;
      const p = points(e);
      if (p.length >= 1) {
        // A finger of a pinch lifted: carry on as a pan from the remaining finger.
        if (g.mode !== "none") gesture.current = { mode: "pan", x: p[0].x, y: p[0].y, travel: TAP_SLOP, tap: false };
        return;
      }
      gesture.current = { mode: "none" };
      if (g.mode !== "pan" || !g.tap || g.travel >= TAP_SLOP) {
        lastTap.current = null;
        return;
      }
      const now = performance.now();
      const prev = lastTap.current;
      if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(g.x - prev.x, g.y - prev.y) < DOUBLE_TAP_PX) {
        lastTap.current = null;
        apply((v, box) => (v.z >= MAX_ZOOM ? IDENTITY : zoomAt(v, v.z + ZOOM_STEP, g.x, g.y, box)));
      } else {
        lastTap.current = { t: now, x: g.x, y: g.y };
      }
    };

    const cancel = () => {
      gesture.current = { mode: "none" };
    };

    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", cancel);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", cancel);
    };
  }, [apply]);

  // A new width (rotation, resize) invalidates the measured box: back to 1×.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let width: number | null = null;
    const observer = new ResizeObserver(() => {
      const w = el.getBoundingClientRect().width;
      if (width !== null && Math.abs(w - width) > 0.5 && viewRef.current.z !== 1) commit(IDENTITY);
      width = w;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [commit]);

  // Keyboard focus on a pin outside the zoomed window brings it into view.
  const onFocus = (event: React.FocusEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    const target = event.target;
    if (!viewport || viewRef.current.z === 1 || !(target instanceof HTMLElement) || !target.matches("[data-pin]")) return;
    const v = viewport.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx < v.left || cx > v.right || cy < v.top || cy > v.bottom) reveal(target);
  };

  const centre = (delta: number) =>
    apply((v, box) => zoomAt(v, Math.round(v.z) + delta, box.w / 2, box.h / 2, box));

  const zoomed = view.z !== 1;
  const button =
    "flex size-9 items-center justify-center text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4";

  return (
    <div
      ref={viewportRef}
      data-zoom-viewport
      data-zoom={view.z}
      className="relative max-md:touch-pan-y max-md:overflow-clip"
      style={zoomed ? { height: lockedHeight, touchAction: "none" } : undefined}
    >
      <div
        ref={contentRef}
        data-zoom-content
        onFocus={onFocus}
        className={cn(contentClassName)}
        style={zoomed ? { width: `${view.z * 100}%`, left: view.x, top: view.y } : undefined}
      >
        {children}
      </div>
      <div
        role="group"
        aria-label="Map zoom"
        data-zoom-controls
        className="absolute bottom-2 left-2 z-[4] flex divide-x divide-border overflow-hidden rounded-full border border-border bg-background/90 shadow-sm backdrop-blur-sm md:hidden"
      >
        <button type="button" aria-label="Zoom in" disabled={view.z >= MAX_ZOOM} onClick={() => centre(ZOOM_STEP)} className={button}>
          <Plus aria-hidden />
        </button>
        <button type="button" aria-label="Zoom out" disabled={!zoomed} onClick={() => centre(-ZOOM_STEP)} className={button}>
          <Minus aria-hidden />
        </button>
        <button type="button" aria-label="Reset zoom" disabled={!zoomed} onClick={() => commit(IDENTITY)} className={button}>
          <RotateCcw aria-hidden />
        </button>
      </div>
    </div>
  );
}
