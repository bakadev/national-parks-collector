import type { MapRegionId } from "@/lib/pin-region";

/**
 * The stitched completion badge's size per region, as a multiple of its lower-48 size
 * (radius 8.6 SVG units plus its ring). Insets are drawn at roughly half the lower-48 scale,
 * so their badges are scaled up to read at a similar size.
 */
export const BADGE_SCALE: Record<MapRegionId, number> = { lower48: 1, ak: 1.5, hi: 1.5, as: 1.2, vi: 1.2 };

/**
 * Minimum distance (SVG units) from a badge centre to any pin or leader anchor in its region:
 * the badge radius plus the largest pin-dot radius in that region's units (the 14px dot on
 * desktop, the 7px dot on a 390px phone), so a badge never sits on a dot.
 */
export const BADGE_CLEARANCE: Record<MapRegionId, number> = { lower48: 20, ak: 28, hi: 32, as: 20, vi: 20 };
