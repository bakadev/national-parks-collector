import type { MapRegionId } from "@/lib/pin-region";

/** The badge's outer disc (lower-48 SVG units) and its ring stroke, as state-fill.tsx draws them. */
export const BADGE_DISC_R = 8.6;
export const BADGE_RING_W = 1.1;

/**
 * The stitched completion badge's size per region, as a multiple of its lower-48 size.
 * Insets are drawn at roughly half the lower-48 scale, so their badges are scaled up to read
 * at a similar size.
 */
export const BADGE_SCALE: Record<MapRegionId, number> = { lower48: 1, ak: 1.5, hi: 1.5, as: 1.2, vi: 1.2 };

/** The badge's drawn radius (disc plus the outer half of its ring) in a region's SVG units. */
export function badgeRadius(region: MapRegionId): number {
  return (BADGE_DISC_R + BADGE_RING_W / 2) * BADGE_SCALE[region];
}

/**
 * The largest pin-dot radius in each region's SVG units: the 14px dot on a desktop map
 * (~1.2 px/unit in the lower 48, ~0.55–0.8 in the insets) or the 7px dot on a 390px phone
 * (~0.36 px/unit in the lower 48), whichever is larger in units.
 */
export const PIN_DOT_R: Record<MapRegionId, number> = { lower48: 10, ak: 11, hi: 13, as: 9, vi: 9 };

/** Gap kept between a badge's edge and a pin dot's edge, in SVG units. */
export const BADGE_PIN_GAP = 2;

/** Minimum distance from a badge centre to any pin or leader anchor in its region. */
export function badgeClearance(region: MapRegionId): number {
  return badgeRadius(region) + PIN_DOT_R[region] + BADGE_PIN_GAP;
}
