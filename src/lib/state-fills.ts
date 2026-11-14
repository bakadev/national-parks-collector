import { PARKS } from "@/data/parks";
import { STATE_ART_FOCUS, type ArtFocus } from "@/data/state-art";
import { STATE_FIPS } from "@/data/states";
import { hasRealArt } from "@/lib/art";
import type { CollectionData } from "@/lib/collection/types";
import { MAP } from "@/lib/map";
import { statesWithParks } from "@/lib/parks";
import { completedStates } from "@/lib/states";

/** How a complete state is drawn on the map: its featured park's art, or the stitched green. */
export type StateFill = { kind: "art"; slug: string } | { kind: "stitched" };

/**
 * A lower-48 state whose projected bounding box (w × h, in the 960×600 map's units) is under
 * this is "small": its art is too cropped to read as complete on its own, so it keeps the star
 * badge on top (see `keepsBadge`). Maine's box is about 65 × 103 = 6,700; Tennessee's (7,900) is
 * the next state with a park above it.
 */
export const SMALL_STATE_AREA = 7000;

const CODE_BY_FIPS: Record<string, string> = Object.fromEntries(
  Object.entries(STATE_FIPS).map(([code, fips]) => [fips, code]),
);

const LOWER48 = new Map(MAP.regions.lower48.states.map((s) => [s.fips, s]));

/** Two-letter state code for a FIPS code. */
export function stateCodeForFips(fips: string): string | undefined {
  return CODE_BY_FIPS[fips];
}

/** True for a lower-48 state whose bounding box is under SMALL_STATE_AREA. */
export function isSmallState(code: string): boolean {
  const state = LOWER48.get(STATE_FIPS[code]);
  if (!state) return false;
  const [, , w, h] = state.bbox;
  return w * h < SMALL_STATE_AREA;
}

/** The lower-48 states with parks that count as small (they keep the star badge over their art). */
export function smallStatesWithParks(): string[] {
  return statesWithParks().filter(isSmallState).sort();
}

/**
 * True when a complete state shows the star badge even over art: insets and small states, whose
 * art alone is too small to read as "complete" at map scale. Stitched states always show it.
 * (A state whose geometry has no room for a badge shows none either way.)
 */
export function keepsBadge(code: string): boolean {
  return !LOWER48.has(STATE_FIPS[code]) || isSmallState(code);
}

const time = (iso: string | undefined) => {
  const t = iso === undefined ? NaN : Date.parse(iso);
  return Number.isNaN(t) ? Infinity : t;
};

/**
 * The fill for every complete state (and only those), insets and small states included: art when
 * the state has a collected park with real art, featuring the earliest-collected such park (ties
 * by slug). A complete state with no art gets the stitched green.
 */
export function stateFills(
  data: CollectionData,
  hasArt: (slug: string) => boolean = hasRealArt,
): Record<string, StateFill> {
  const out: Record<string, StateFill> = {};
  for (const code of completedStates(new Set(Object.keys(data.parks)))) {
    const featured = PARKS.filter((p) => p.states.includes(code) && hasArt(p.slug))
      // A missing or malformed record sorts last rather than throwing.
      .map((p) => ({ slug: p.slug, at: time(data.parks[p.slug]?.collectedAt) }))
      .sort((a, b) => a.at - b.at || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))[0];
    out[code] = featured ? { kind: "art", slug: featured.slug } : { kind: "stitched" };
  }
  return out;
}

/** The crop hint for a park's art in a state, if one was tuned. */
export function artFocus(slug: string, code: string): ArtFocus | undefined {
  return STATE_ART_FOCUS[slug]?.[code];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * Where to draw art (aspect = width / height) so it covers a state's bounding box: cover-fit,
 * times `zoom`, with the focal point on the box centre, slid back if needed so the art still
 * covers the whole box.
 */
export function artPlacement(
  [bx, by, bw, bh]: readonly [number, number, number, number],
  focus: ArtFocus | undefined,
  aspect: number,
): { x: number; y: number; width: number; height: number } {
  const zoom = Math.max(1, focus?.zoom ?? 1);
  const width = Math.max(bw, bh * aspect) * zoom;
  const height = width / aspect;
  const x = clamp(bx + bw / 2 - (focus?.x ?? 0.5) * width, bx + bw - width, bx);
  const y = clamp(by + bh / 2 - (focus?.y ?? 0.5) * height, by + bh - height, by);
  return { x: r2(x), y: r2(y), width: r2(width), height: r2(height) };
}
