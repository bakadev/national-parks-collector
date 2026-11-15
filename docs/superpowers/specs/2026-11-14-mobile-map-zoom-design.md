# Mobile map zoom: design

Approved by the owner on 2026-11-14.

## Why

On a phone, pinching the map zooms the whole page. The fixed bottom tab bar slides out of reach until you zoom back out, and the pins (a 7px dot, neighbours touching at 390px) are hard to hit. Zoom should happen inside the map so pins are easier to target and the rest of the page stays put.

## Goals

- Under 768px, a pinch that starts on the lower-48 map zooms the map only, 1× to 4×, centred on the fingers.
- One finger pans when zoomed in. At 1× it scrolls the page as today.
- Pins keep their size at every zoom level, so they spread apart.
- `Zoom in`, `Zoom out` and `Reset zoom` buttons in the map's lower-left corner (over the ocean). Double-tap on the map zooms in a step, and resets at 4×.
- Picking a park from search, or focusing a pin with the keyboard, pans a zoomed map to that pin.
- The map box keeps the size it has at 1×.

## Non-goals

- Desktop and tablet (768px and up): no change.
- The inset tiles (Alaska, Hawaiʻi, American Samoa, Virgin Islands) do not zoom. Alaska is the first candidate if it still feels cramped.
- Blocking page zoom for a pinch that starts outside the map. iOS does not allow it, and it is an accessibility feature.
- Animated zoom steps.

## Anti-goals

- The map must never trap page scrolling at 1×.
- No change to what the server renders, and no hydration mismatch.

## Approaches

1. **Zoom inside the map box (picked).** Fixes the reported problem where it happens, with no extra step.
2. **Full-screen map mode.** More room, but an extra tap, and it hides the tab bar the owner wants reachable.
3. **Buttons only.** Pinching the map would still zoom the page.

## How

- `src/lib/map-zoom.ts`: pure view maths (`{ z, x, y }`, clamp, zoom about a point, pan, centre on a point).
- `src/components/map/zoom-pane.tsx`: wraps the lower-48 region. A clipped viewport (`overflow: clip`, so focus can never scroll it) holds a content layer. Zoom sets the content's width to `z × 100%` and translates it; pins are positioned in percent, so they spread while keeping their size, and the SVG stays sharp. The viewport's height is locked to its 1× height while zoomed.
- Gestures use native non-passive touch listeners: two fingers always zoom (and `preventDefault`, which stops the page zoom); one finger pans and prevents default only when zoomed. CSS `touch-action` is `pan-y` at 1× and `none` when zoomed. Gestures are ignored at 768px and up; the buttons are hidden there.
- A width change (rotation) resets to 1×.
- No new dependency.

## Left to the builder

Button styling (match the map's existing chrome), exact tap thresholds.

## Known limits

- Zoom re-lays out the map on each pinch frame. Verified in Playwright's Chromium and WebKit phone emulation, not on a physical phone.
