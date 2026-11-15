/** The map's zoom view: `z` is the zoom factor, `x`/`y` the content's offset in px (never > 0). */
export type View = { z: number; x: number; y: number };

/**
 * The viewport at 1×, in px. The content has fixed padding around a scalable map, so its height
 * does not scale by `z` exactly: `aspect` is the map's own height / width.
 */
export type Box = { w: number; h: number; aspect: number };

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
export const ZOOM_STEP = 1;
export const IDENTITY: View = { z: 1, x: 0, y: 0 };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** The content's size at zoom `z`. */
export function contentSize(z: number, box: Box) {
  return { w: z * box.w, h: box.h + (z - 1) * box.w * box.aspect };
}

/** Keeps zoom in range and the content covering the viewport. */
export function clampView(v: View, box: Box): View {
  const z = clamp(v.z, MIN_ZOOM, MAX_ZOOM);
  if (z === 1) return IDENTITY;
  const size = contentSize(z, box);
  // `+ 0` turns a clamped -0 into 0.
  return { z, x: clamp(v.x, box.w - size.w, 0) + 0, y: clamp(v.y, box.h - size.h, 0) + 0 };
}

/** Zooms to `z`, keeping the content under the viewport point (px, py) where it is. */
export function zoomAt(v: View, z: number, px: number, py: number, box: Box): View {
  const next = clamp(z, MIN_ZOOM, MAX_ZOOM);
  const from = contentSize(v.z, box);
  const to = contentSize(next, box);
  return clampView(
    { z: next, x: px - ((px - v.x) / from.w) * to.w, y: py - ((py - v.y) / from.h) * to.h },
    box,
  );
}

export function panBy(v: View, dx: number, dy: number, box: Box): View {
  return clampView({ z: v.z, x: v.x + dx, y: v.y + dy }, box);
}

/** Brings the content point at fractions (fx, fy) of its size to the viewport's centre. */
export function centreOn(v: View, fx: number, fy: number, box: Box): View {
  const size = contentSize(v.z, box);
  return clampView({ z: v.z, x: box.w / 2 - fx * size.w, y: box.h / 2 - fy * size.h }, box);
}
