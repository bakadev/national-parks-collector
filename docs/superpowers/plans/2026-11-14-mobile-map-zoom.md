# Mobile Map Zoom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Under 768px, pinch, drag, double-tap and buttons zoom the lower-48 map inside its own box instead of zooming the page.

**Architecture:** Pure view maths in `src/lib/map-zoom.ts`; a `ZoomPane` client component that owns the view state, native touch listeners and the buttons; `USMap` wraps its lower-48 region in it and asks it to reveal a pin on a search pick.

**Tech Stack:** React 19, Tailwind v4, lucide-react, Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-14-mobile-map-zoom-design.md`

## Global Constraints

- Node 24. Tests, lint, typecheck and build green before each commit. No push.
- Zoom range 1 to 4; button and double-tap step is 1.
- Phones only: gestures ignored when `matchMedia(DESKTOP_QUERY)` matches; buttons `md:hidden`.
- No new dependency. No change to server-rendered markup beyond the wrapper and buttons.
- Pins must not gain a `transform` (see the comment in `map-pin.tsx`).

## Review Focus

- One-finger drag at 1× must not call `preventDefault` (page scroll). Test in Task 2.
- Pinch that would exceed 4× or go below 1× clamps; pan cannot show space past the map edge. Tests in Task 1.
- Keyboard focus on a pin outside the zoomed window brings it into view. Test in Task 2.
- Rotation or resize while zoomed resets to 1×. Test in Task 2.
- A 2→1 finger change mid-gesture must not jump the map. Test in Task 2.

---

### Task 1: View maths

**Files:** Create `src/lib/map-zoom.ts`, `src/lib/map-zoom.test.ts`.

**Interfaces (produces):**

```ts
export type View = { z: number; x: number; y: number };      // x, y: content offset in px, ≤ 0
export type Box = { w: number; h: number; aspect: number };  // viewport at 1×; aspect = scalable h/w
export const MIN_ZOOM = 1, MAX_ZOOM = 4, ZOOM_STEP = 1;
export const IDENTITY: View;
export function contentSize(z: number, box: Box): { w: number; h: number }; // w = z·w, h = h + (z−1)·w·aspect
export function clampView(v: View, box: Box): View;
export function zoomAt(v: View, z: number, px: number, py: number, box: Box): View; // keeps the point under (px, py)
export function panBy(v: View, dx: number, dy: number, box: Box): View;
export function centreOn(v: View, fx: number, fy: number, box: Box): View;  // fx, fy: fractions of the content
```

- [ ] Tests: clamp z to [1, 4]; at z=1 the view is always `IDENTITY`; `zoomAt` to 2 about the box centre gives `x = −w/2`; about the top-left corner gives `x = 0, y = 0`; pan past an edge clamps to `w − contentW` and `0`; `centreOn(…, 1, 1)` clamps to the far corner.
- [ ] Run, see them fail, implement, see them pass, commit.

### Task 2: ZoomPane

**Files:** Create `src/components/map/zoom-pane.tsx`, `src/components/map/zoom-pane.test.tsx`.

**Interfaces (produces):**

```tsx
export type ZoomPaneHandle = { reveal(el: HTMLElement): void }; // no-op at 1×
export function ZoomPane(props: {
  aspect: number; contentClassName?: string; children: ReactNode; ref?: Ref<ZoomPaneHandle>;
}): JSX.Element;
```

Markup: viewport `div[data-zoom-viewport][data-zoom="<z>"]` → content `div[data-zoom-content]` (gets `contentClassName`) + a `role="group"` "Map zoom" with buttons `Zoom in`, `Zoom out`, `Reset zoom` (`Zoom out` and `Reset zoom` disabled at 1×, `Zoom in` at 4×).

- [ ] Tests (jsdom, mocked viewport rect 366×263, synthetic `touchstart/move/end` events with a `touches` array): buttons step and disable; content width becomes `200%`; two-finger spread zooms and prevents default; one finger at 1× does not prevent default, when zoomed it pans and does; lifting one finger of two then moving does not jump; double-tap zooms, on a pin it does not; desktop `matchMedia` ignores gestures; `reveal` and pin `focusin` centre the pin; a `ResizeObserver` width change resets.
- [ ] Run, fail, implement, pass, commit.

### Task 3: Wire into the map, e2e, docs

**Files:** Modify `src/components/map/us-map.tsx`, `src/components/map/map.test.tsx` (only if a selector breaks), `docs/HANDOFF.md`. Create `e2e/map-zoom.spec.ts`.

- [ ] `USMap`: the lower-48 wrapper becomes `<ZoomPane aspect={h/w} contentClassName="relative px-3 pt-3.5 pb-5 lg:p-[1.5%]">`; in the existing external-open layout effect, call `reveal(pin)`.
- [ ] e2e (phone projects, tag `@webkit`): `Zoom in` spreads two neighbouring pins apart while a pin's box stays 44px and the map box keeps its height; the tab bar stays visible and `visualViewport.scale` is 1; a synthetic pinch zooms; a search pick while zoomed lands the pin inside the map box; desktop shows no zoom buttons.
- [ ] HANDOFF: status line and a Deviations log entry.
- [ ] Full suite: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:e2e`. Commit.
