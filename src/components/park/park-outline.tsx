import outlines from "@/data/park-outlines.generated.json";
import { getPark, parkFullName } from "@/lib/parks";
import { cn } from "@/lib/utils";

type Outline = { d: string; w: number; h: number };
const OUTLINES = outlines as Record<string, Outline>;

/**
 * The park's boundary as a quiet filled silhouette (from `npm run gen:outlines`). The SVG fits
 * inside the box the className gives it, keeping its shape. Renders nothing when the park has no outline.
 */
export function ParkOutline({ slug, className }: { slug: string; className?: string }) {
  const outline = OUTLINES[slug];
  const park = getPark(slug);
  if (!outline || !park) return null;
  return (
    <svg
      role="img"
      aria-label={`Outline of ${parkFullName(park)}`}
      viewBox={`0 0 ${outline.w} ${outline.h}`}
      className={cn("shrink-0 text-primary/70", className)}
    >
      <path d={outline.d} fill="currentColor" />
    </svg>
  );
}
