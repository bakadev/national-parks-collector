import type { CelebrationStep } from "@/components/celebration/celebration-context";

/** The sheet is offered at most this many times, ever. */
export const MAX_SHEET_SHOWINGS = 2;

/**
 * Which park the sign-up sheet should celebrate after a celebration session, if any.
 * First showing: the session's park. Second: only when it unlocked a milestone other
 * than "First park" (that one is celebrated together with the first park).
 */
export function sheetToShow(timesShown: number, shown: CelebrationStep[]): { slug: string } | null {
  if (timesShown >= MAX_SHEET_SHOWINGS) return null;
  const park = shown.find((s) => s.kind === "park");
  if (!park) return null;
  if (timesShown === 1 && !shown.some((s) => s.kind === "milestone" && s.id !== "first")) return null;
  return { slug: park.slug };
}
