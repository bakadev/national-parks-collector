"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import Link from "next/link";
import { useCollectAction } from "@/components/celebration/celebration-context";
import { Patch } from "@/components/patch";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Popover } from "@/components/ui/popover";
import { STATE_NAMES } from "@/data/states";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { getPark } from "@/lib/parks";
import { cn } from "@/lib/utils";

type Variant = "popover" | "sheet";

type ParkCardContentProps = {
  slug: string;
  /** `popover` follows the Home board's card, `sheet` the phone board's bottom sheet. */
  variant?: Variant;
  /** Called just before a collect (not an un-collect), so the host can close the card. */
  onBeforeCollect?: () => void;
};

export function parkSubtitle(states: readonly string[], established: number): string {
  return `${states.map((s) => STATE_NAMES[s] ?? s).join(", ")} · Est. ${established}`;
}

/** Patch, name, states and year, a Collect toggle and a link to the park page. */
export function ParkCardContent({ slug, variant = "popover", onBeforeCollect }: ParkCardContentProps) {
  const { toggle, isCollected } = useCollectAction();
  const park = getPark(slug);
  if (!park) return null;
  const collected = isCollected(slug);
  const sheet = variant === "sheet";
  // In the sheet the park name is the drawer's accessible title; the popover is labelled by its container.
  const NameTag = sheet ? DrawerTitle : "p";

  return (
    <div className={cn("flex flex-col", sheet ? "gap-4" : "gap-3.5")}>
      <div className={cn("flex items-center", sheet ? "gap-4" : "gap-3.5")}>
        <Patch slug={park.slug} name={park.name} collected={collected} size="sm" />
        <div className="flex min-w-0 flex-col gap-1">
          <NameTag
            className={cn(
              "m-0 font-display font-semibold text-foreground",
              sheet ? "text-[22px] leading-[1.1]" : "text-xl leading-tight tracking-[0.02em]",
            )}
          >
            {park.name} National Park
          </NameTag>
          <p className="text-sm text-muted-foreground">{parkSubtitle(park.states, park.established)}</p>
        </div>
      </div>
      <div className={cn(sheet ? "grid grid-cols-2 gap-2.5" : "flex items-center justify-between gap-2.5")}>
        <button
          type="button"
          aria-pressed={collected}
          onClick={() => {
            if (!collected) onBeforeCollect?.();
            toggle(slug);
          }}
          className={cn(
            "inline-flex cursor-pointer items-center justify-center rounded-full font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            sheet ? "min-h-12 text-[15px]" : "min-h-11 px-4 text-sm",
            collected
              ? "bg-primary text-primary-foreground hover:bg-primary/90"
              : "border-2 border-primary bg-(--map-card-button) text-primary hover:bg-accent",
          )}
        >
          {collected ? "✓ Collected" : "Collect"}
        </button>
        <Link
          href={`/parks/${park.slug}`}
          className={cn(
            "inline-flex items-center justify-center rounded-full font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50",
            sheet ? "min-h-12 border border-(--map-search-border) text-[15px]" : "min-h-11 px-1 text-sm",
          )}
        >
          View park →
        </Link>
      </div>
    </div>
  );
}

type FocusTarget = () => HTMLElement | null | undefined;

type ResponsiveParkCardProps = {
  slug: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Desktop only: the element the popover points at (the park's pin). */
  anchor?: () => Element | null;
  /** Where focus goes when the card closes (the pin, or the search input). */
  returnFocus?: FocusTarget;
};

/**
 * The park card: a popover anchored to the pin on desktop, a bottom sheet on phones.
 * Collecting closes the card first, so the celebration dialog has the stage to itself
 * and focus comes back to the pin (or search) when it closes.
 */
export function ResponsiveParkCard({ slug, open, onOpenChange, anchor, returnFocus }: ResponsiveParkCardProps) {
  const isDesktop = useIsDesktop();
  const park = slug ? getPark(slug) : undefined;
  if (!park) return null;

  const label = `${park.name} National Park`;
  const finalFocus = () => returnFocus?.() ?? true;
  const beforeCollect = () => {
    returnFocus?.()?.focus();
    onOpenChange(false);
  };

  if (isDesktop) {
    return (
      <Popover open={open} onOpenChange={(next) => onOpenChange(next)}>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Positioner
            anchor={anchor}
            side="bottom"
            align="center"
            sideOffset={4}
            collisionPadding={16}
            className="isolate z-40"
          >
            <PopoverPrimitive.Popup
              data-slot="popover-content"
              aria-label={label}
              finalFocus={finalFocus}
              className="w-[300px] origin-(--transform-origin) rounded-[18px] bg-card p-4 text-card-foreground shadow-(--shadow-map-card) ring-1 ring-border outline-none duration-150 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95"
            >
              <ParkCardContent slug={park.slug} onBeforeCollect={beforeCollect} />
            </PopoverPrimitive.Popup>
          </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
      </Popover>
    );
  }

  return (
    <Drawer open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DrawerContent
        finalFocus={finalFocus}
        className="rounded-t-[22px]! border-t-0! bg-card shadow-(--shadow-map-sheet)"
      >
        <div className="flex flex-col gap-4 px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))]">
          <div aria-hidden className="h-[5px] w-10 self-center rounded-full bg-(--map-search-border)" />
          <ParkCardContent slug={park.slug} variant="sheet" onBeforeCollect={beforeCollect} />
          <DrawerClose className="relative -mt-1 min-h-9 cursor-pointer self-center rounded-full px-5 text-sm font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']">
            Close
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
