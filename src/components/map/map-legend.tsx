import { cn } from "@/lib/utils";

/** Collected / Not yet / State complete, drawn like the map's own pins and fills. */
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
        <span aria-hidden className="h-2.5 w-3.5 rounded-[3px] bg-state-complete" />
        State complete
      </li>
    </ul>
  );
}
