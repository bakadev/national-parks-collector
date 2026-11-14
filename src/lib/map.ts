import generated from "@/data/map.generated.json";
import type { MapRegionId } from "@/lib/pin-region";

export { pinRegion, type MapRegionId } from "@/lib/pin-region";
export { BADGE_CLEARANCE, BADGE_SCALE } from "@/lib/map-badge";

export type MapState = {
  fips: string;
  d: string;
  /** Projected bounding box, [x, y, w, h] in the region's SVG units. */
  bbox: [number, number, number, number];
  /** Centre of the stitched completion badge: inside the state, clear of every pin. */
  badge: [number, number];
};

export type MapData = {
  regions: Record<MapRegionId, { viewBox: [number, number]; states: MapState[] }>;
  pins: Record<string, { region: MapRegionId; x: number; y: number; ax: number; ay: number }>;
};

// Precomputed by scripts/build-map.ts (npm run gen:map): plain SVG data, no mapping library at runtime.
export const MAP = generated as unknown as MapData;
