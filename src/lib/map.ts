import generated from "@/data/map.generated.json";
import type { MapRegionId } from "@/lib/pin-region";

export { pinRegion, type MapRegionId } from "@/lib/pin-region";

export type MapData = {
  regions: Record<MapRegionId, { viewBox: [number, number]; states: { fips: string; d: string }[] }>;
  pins: Record<string, { region: MapRegionId; x: number; y: number; ax: number; ay: number }>;
};

// Precomputed by scripts/build-map.ts (npm run gen:map): plain SVG data, no mapping library at runtime.
export const MAP = generated as unknown as MapData;
