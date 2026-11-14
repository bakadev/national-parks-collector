import { PARKS } from "@/data/parks";
import { MILESTONES, type Milestone } from "@/data/milestones";
import type { CollectionData } from "@/lib/collection/types";

export { MILESTONES, type Milestone, type MilestoneId } from "@/data/milestones";

export type MilestoneProgress = {
  got: number;
  of: number;
  unlocked: boolean;
  remaining: string[];
  unlockedAt: string | null;
};

const MANIFEST_ORDER = PARKS.map((p) => p.slug);
const KNOWN = new Set(MANIFEST_ORDER);

const time = (iso: string) => Date.parse(iso);

/** Collected park slugs with their dates, earliest first. Unknown slugs are ignored. */
function collectedEntries(data: CollectionData): { slug: string; at: string }[] {
  return Object.entries(data.parks)
    .filter(([slug]) => KNOWN.has(slug))
    .map(([slug, entry]) => ({ slug, at: entry.collectedAt }))
    .sort((a, b) => time(a.at) - time(b.at));
}

export function milestoneProgress(m: Milestone, data: CollectionData): MilestoneProgress {
  const entries = collectedEntries(data);

  if (m.rule.kind === "count") {
    const n = m.rule.n;
    const unlocked = entries.length >= n;
    return {
      got: Math.min(entries.length, n),
      of: n,
      unlocked,
      remaining: [],
      unlockedAt: unlocked ? entries[n - 1].at : null,
    };
  }

  const wanted = new Set(m.rule.slugs);
  const collected = new Map(entries.map((e) => [e.slug, e.at]));
  // Manifest order for remaining slugs.
  const remaining = MANIFEST_ORDER.filter((slug) => wanted.has(slug) && !collected.has(slug));
  const unlocked = remaining.length === 0;
  const latest = unlocked
    ? m.rule.slugs
        .map((slug) => collected.get(slug)!)
        .reduce((a, b) => (time(b) > time(a) ? b : a))
    : null;

  return {
    got: m.rule.slugs.length - remaining.length,
    of: m.rule.slugs.length,
    unlocked,
    remaining,
    unlockedAt: latest,
  };
}

/** Milestones that went from locked to unlocked between `before` and `after`, in MILESTONES order. */
export function newlyUnlocked(before: CollectionData, after: CollectionData): Milestone[] {
  return MILESTONES.filter(
    (m) => !milestoneProgress(m, before).unlocked && milestoneProgress(m, after).unlocked,
  );
}
