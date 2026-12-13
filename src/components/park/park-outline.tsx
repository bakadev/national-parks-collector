import { cn } from "@/lib/utils";

/** A park boundary silhouette from `npm run gen:outlines`: an SVG path and its viewBox size. */
export type Outline = { d: string; w: number; h: number };

/**
 * The park's boundary as a quiet filled silhouette. The SVG fits inside the box the className gives
 * it, keeping its shape. Pure: the server looks the outline up (park-outlines.ts), so the outlines
 * file never ships to the browser.
 */
export function ParkOutline({ outline, name, className }: { outline: Outline; name: string; className?: string }) {
  return (
    <svg
      role="img"
      aria-label={`Outline of ${name}`}
      viewBox={`0 0 ${outline.w} ${outline.h}`}
      className={cn("shrink-0 text-primary/70", className)}
    >
      <path d={outline.d} fill="currentColor" />
    </svg>
  );
}
