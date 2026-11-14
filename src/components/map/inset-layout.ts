import { MAP, type MapRegionId } from "@/lib/map";

export type InsetId = Exclude<MapRegionId, "lower48">;

/**
 * Where the insets sit over the ocean at ≥lg, in % of the map box (left/right/width are
 * % of its width, bottom is % of its height, as in CSS). Kept clear of every lower-48 pin's
 * 44px hit area and of all land; `inset-layout.test.ts` checks it across lg widths.
 */
export const INSET_LAYOUT: Record<InsetId, { label: string; width: number; bottom: number; left?: number; right?: number }> = {
  ak: { label: "Alaska", left: 1.2, bottom: 2.2, width: 18 },
  hi: { label: "Hawaiʻi", left: 20.2, bottom: 2.2, width: 11.5 },
  as: { label: "American Samoa", right: 1.2, bottom: 23, width: 12 },
  vi: { label: "Virgin Islands", right: 1.2, bottom: 2.2, width: 12 },
};

export const INSET_ORDER: InsetId[] = ["ak", "hi", "as", "vi"];

/** ≥lg padding around the lower-48 SVG, in % of the map width. */
export const LOWER48_PAD = 1.5;
/** Inset tile padding around its SVG (left, right and top), in % of the tile width. */
export const INSET_PAD = 6;
/** Inset label row (4px + 9px + 8px, one line: it never wraps) plus the tile's 1.5px borders. */
export const INSET_LABEL_PX = 24;

type Rect = { left: number; top: number; right: number; bottom: number };

/** The ≥lg map box size for a given width `w` (px). */
export function mapBox(w: number) {
  const [vw, vh] = MAP.regions.lower48.viewBox;
  const scale = (w * (1 - (2 * LOWER48_PAD) / 100)) / vw;
  return { scale, height: (2 * LOWER48_PAD * w) / 100 + vh * scale };
}

/** A lower-48 point (SVG units) in map-box pixels at width `w`. */
export function lower48Px(x: number, y: number, w: number) {
  const { scale } = mapBox(w);
  const pad = (LOWER48_PAD * w) / 100;
  return { x: pad + x * scale, y: pad + y * scale };
}

/** An inset tile's rectangle in map-box pixels at width `w`. */
export function insetRect(id: InsetId, w: number): Rect {
  const { width, bottom, left, right } = INSET_LAYOUT[id];
  const [vw, vh] = MAP.regions[id].viewBox;
  const tw = (width * w) / 100;
  const th = tw * (INSET_PAD / 100) + tw * (1 - (2 * INSET_PAD) / 100) * (vh / vw) + INSET_LABEL_PX;
  const { height } = mapBox(w);
  const l = left !== undefined ? (left * w) / 100 : w - ((right ?? 0) * w) / 100 - tw;
  const b = height - (bottom * height) / 100;
  return { left: l, right: l + tw, top: b - th, bottom: b };
}
