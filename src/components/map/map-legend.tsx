import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** The map's hatched "stitched" green, as a CSS fill. */
const STITCH: CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(-45deg, var(--map-stitch-line) 0 0.8px, var(--map-stitch) 0.8px 3px)",
  backgroundColor: "var(--map-stitch)",
};

/** A toned sky-over-land hint of the park art (no image, so the legend loads no art). */
const ART: CSSProperties = {
  backgroundImage:
    "linear-gradient(to bottom, color-mix(in srgb, var(--sunset) 45%, var(--map-land)) 0 42%, color-mix(in srgb, var(--primary) 60%, var(--map-land)) 42% 100%)",
  boxShadow: "inset 0 0 0 1.5px var(--map-complete-keyline)",
};

/** Collected / Not yet / State complete (stitched) / with park art, drawn like the map itself. */
export function MapLegend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-[18px] gap-y-2 text-[13px] text-muted-foreground", className)}>
      <li className="flex items-center gap-2">
        <span aria-hidden className="size-3 rounded-full border-[1.5px] border-(--map-pin-collected-stroke) bg-sunset shadow-[0_0_0_0.5px_var(--map-pin-stroke)]" />
        Collected
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden className="size-3 rounded-full border-[1.5px] border-(--map-pin-stroke) bg-(--map-pin)" />
        Not yet
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden style={STITCH} className="h-2.5 w-3.5 rounded-[2px] border border-(--map-complete-border)" />
        State complete
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden style={ART} className="h-2.5 w-3.5 rounded-[2px] border border-(--map-complete-border)" />
        with park art
      </li>
    </ul>
  );
}
