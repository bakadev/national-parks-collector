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

/** Public URL of a milestone's badge art, or null when the badge should draw its icon fallback. */
export function badgeSrc(id: MilestoneId): string | null {
  return ART.badges[id] ?? null;
}
