import "server-only";
import outlines from "@/data/park-outlines.generated.json";
import type { Outline } from "./park-outline";

const OUTLINES = outlines as Record<string, Outline>;

/** The park's outline, or null when it has none. Server-only: the file is ~65 KB of paths. */
export function parkOutline(slug: string): Outline | null {
  return OUTLINES[slug] ?? null;
}
