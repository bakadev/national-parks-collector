import generated from "@/data/map.generated.json";
import type { MapRegionId } from "@/lib/pin-region";

export { pinRegion, type MapRegionId } from "@/lib/pin-region";
export { BADGE_SCALE, badgeClearance, badgeRadius } from "@/lib/map-badge";

export type MapState = {
  fips: string;
  d: string;
  /** Projected bounding box, [x, y, w, h] in the region's SVG units. */
  bbox: [number, number, number, number];
  /**
   * Centre of the stitched completion badge: fully inside the state and clear of every pin,
   * or null when no spot in the state fits it (the hatch alone then shows completion).
   */
  badge: [number, number] | null;
};

export type MapData = {
  regions: Record<MapRegionId, { viewBox: [number, number]; states: MapState[] }>;
  pins: Record<string, { region: MapRegionId; x: number; y: number; ax: number; ay: number }>;
};

// Precomputed by scripts/build-map.ts (npm run gen:map): plain SVG data, no mapping library at runtime.
export const MAP = generated as unknown as MapData;
