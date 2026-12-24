"use client";

import type { ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PARKS } from "@/data/parks";
import { cn } from "@/lib/utils";
import { WISHLIST_LABEL } from "@/lib/wishlist";
import type { GroupBy, Show } from "./group-parks";

const GROUP_OPTIONS: { value: GroupBy; label: ReactNode }[] = [
  { value: "az", label: "A–Z" },
  { value: "region", label: "Region" },
  { value: "recent", label: "Recent" },
];

const SHOW_OPTIONS: { value: Show; label: ReactNode }[] = [
  {
    value: "all",
    label: (
      <>
        All<span className="max-md:hidden"> {PARKS.length}</span>
      </>
    ),
  },
  { value: "collected", label: "Collected" },
  { value: "not", label: "Not yet" },
];
const WISHLIST_OPTION: (typeof SHOW_OPTIONS)[number] = { value: "wishlist", label: WISHLIST_LABEL };

// The desktop pill track (both groups) and the phone segmented control (Group by).
const TRACK = "rounded-full bg-[#e9e3d6] p-1 gap-1 dark:bg-muted";
const PILL = cn(
  "h-auto min-h-[38px] rounded-full px-3.5 text-[13px] font-semibold text-muted-foreground",
  "hover:bg-transparent hover:text-foreground",
  "aria-pressed:bg-white aria-pressed:text-foreground aria-pressed:shadow-[0_1px_3px_rgba(0,0,0,0.12)]",
  "dark:aria-pressed:bg-[#3a5249] dark:aria-pressed:shadow-[0_1px_3px_rgba(0,0,0,0.4)]",
);
// Phone "Show" chips: filled forest when picked, outlined otherwise.
const CHIP = cn(
  "max-md:relative max-md:min-h-0 max-md:border max-md:border-(--map-search-border) max-md:bg-transparent max-md:px-3 max-md:py-[7px] max-md:text-foreground max-md:shadow-none",
  "max-md:hover:bg-accent max-md:aria-pressed:border-primary max-md:aria-pressed:bg-primary max-md:aria-pressed:text-primary-foreground max-md:aria-pressed:shadow-none",
  // The desktop pill's dark colours would otherwise win here and leave dark text on dim green.
  "max-md:dark:aria-pressed:bg-primary max-md:dark:aria-pressed:shadow-none",
  // 44px to hit.
  "max-md:after:absolute max-md:after:-inset-y-1.5 max-md:after:inset-x-0 max-md:after:content-['']",
);

type CollectionControlsProps = {
  group: GroupBy;
  show: Show;
  /** Offers the "Want to go" choice; only signed-in people have a wishlist. */
  showWishlist: boolean;
  onGroupChange: (group: GroupBy) => void;
  onShowChange: (show: Show) => void;
  className?: string;
};

/** "Group by" (A–Z / Region / Recent) and "Show" (All 63 / Collected / Not yet, and Want to go when signed in). */
export function CollectionControls({
  group,
  show,
  showWishlist,
  onGroupChange,
  onShowChange,
  className,
}: CollectionControlsProps) {
  return (
    <div className={cn("flex flex-col gap-2.5 md:flex-row md:flex-wrap md:items-center md:gap-3", className)}>
      <ToggleGroup
        aria-label="Group by"
        value={[group]}
        // Pressing the picked option again would clear it; keep a selection.
        onValueChange={(next) => next[0] && onGroupChange(next[0] as GroupBy)}
        spacing={1}
        className={cn(TRACK, "max-md:grid max-md:w-full max-md:grid-cols-3")}
      >
        {GROUP_OPTIONS.map((o) => (
          <ToggleGroupItem key={o.value} value={o.value} className={PILL}>
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <ToggleGroup
        aria-label="Show"
        value={[show]}
        onValueChange={(next) => next[0] && onShowChange(next[0] as Show)}
        spacing={1}
        className={cn(TRACK, "max-md:flex-wrap max-md:gap-2 max-md:bg-transparent max-md:p-0 max-md:dark:bg-transparent")}
      >
        {(showWishlist ? [...SHOW_OPTIONS, WISHLIST_OPTION] : SHOW_OPTIONS).map((o) => (
          <ToggleGroupItem key={o.value} value={o.value} className={cn(PILL, CHIP)}>
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
