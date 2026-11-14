import index from "@/data/art-index.generated.json";
import type { MilestoneId } from "@/data/milestones";
import type { ArtIndex } from "@/lib/art-index";

export { buildArtIndex, type ArtIndex } from "@/lib/art-index";

const ART: ArtIndex = index;

/** Last-resort patch art: the hand-drawn SVG that ships with the repo. */
const PLACEHOLDER_SVG = "/patches/placeholder.svg";

/** Public URL of a park's patch art, falling back to the generic placeholder scene. */
export function patchSrc(slug: string): string {
  return ART.patches[slug] ?? ART.patches.placeholder ?? PLACEHOLDER_SVG;
}

/** True when the park has its own patch art (the generic placeholder doesn't count). */
export function hasRealArt(slug: string): boolean {
  return slug !== "placeholder" && Object.hasOwn(ART.patches, slug);
}

/** Patch art is imported at 580×720 (scripts/import-art.ts resizes to 720 tall). */
export const PATCH_ASPECT = 580 / 720;

/** Public URL of a milestone's badge art, or null when the badge should draw its icon fallback. */
export function badgeSrc(id: MilestoneId): string | null {
  return ART.badges[id] ?? null;
}
