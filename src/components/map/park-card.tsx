"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useCollectAction } from "@/components/celebration/celebration-context";
import { CollectToggle } from "@/components/collect-toggle";
import { Patch } from "@/components/patch";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Popover } from "@/components/ui/popover";
import { WishlistToggle } from "@/components/wishlist/wishlist-toggle";
import type { Park } from "@/data/parks";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { useCollection } from "@/lib/collection/context";
import { useViewOnly } from "@/lib/collection/view-only";
import { getPark, parkFullName } from "@/lib/parks";
import { stateNamesOf } from "@/lib/states";
import { cn } from "@/lib/utils";

type Variant = "popover" | "sheet";

type ParkCardContentProps = {
  slug: string;
  /** `popover` follows the Home board's card, `sheet` the phone board's bottom sheet. */
  variant?: Variant;
  /** Called just before another dialog may open (a collect's celebration, the sign-up prompt), so the host can close the card. */
  onBeforeDialog?: () => void;
};

export function parkSubtitle(park: Pick<Park, "states" | "established">): string {
  return `${stateNamesOf(park)} · Est. ${park.established}`;
}

/** Patch, name, states and year, Collect and wishlist toggles and a link to the park page. */
export function ParkCardContent({ slug, variant = "popover", onBeforeDialog }: ParkCardContentProps) {
  const { isCollected } = useCollectAction();
  // A shared collection: show its state (not the visitor's own) and no Collect button.
  const viewOnly = useViewOnly();
  const shared = useCollection().collected;
  const park = getPark(slug);
  if (!park) return null;
  const collected = viewOnly ? shared.has(slug) : isCollected(slug);
  const sheet = variant === "sheet";
  // In the sheet the park name is the drawer's accessible title; the popover is labelled by its container.
  const NameTag = sheet ? DrawerTitle : "p";

  return (
    <div className={cn("flex flex-col", sheet ? "gap-4" : "gap-3.5")}>
      <div className={cn("flex items-center", sheet ? "gap-4" : "gap-3.5")}>
        <Patch slug={park.slug} name={park.name} collected={collected} size="sm" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <NameTag
            className={cn(
              "m-0 font-display font-semibold text-foreground",
              sheet ? "text-[22px] leading-[1.1]" : "text-xl leading-tight tracking-[0.02em]",
            )}
          >
            {parkFullName(park)}
          </NameTag>
          <p className="text-sm text-muted-foreground">{parkSubtitle(park)}</p>
        </div>
      </div>
      {viewOnly ? (
        <div className={cn(sheet ? "grid" : "flex items-center justify-between gap-2.5")}>
          <p className={cn("font-semibold text-muted-foreground", sheet ? "sr-only" : "text-sm")}>
            {collected ? "Collected" : "Not yet collected"}
          </p>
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
      ) : (
        // The same row as the phone park page's sticky bar, with our park page in place of nps.gov.
        <div className="flex gap-2.5">
          <CollectToggle
            slug={slug}
            name={park.name}
            size={sheet ? "lg" : "md"}
            className="flex-1"
            onBeforeToggle={(wasCollected) => {
              if (!wasCollected) onBeforeDialog?.();
            }}
          />
          <WishlistToggle
            slug={slug}
            name={park.name}
            variant="icon"
            className={cn("border", sheet && "size-12")}
            onBeforePrompt={onBeforeDialog}
          />
          <Link
            href={`/parks/${park.slug}`}
            aria-label={`View ${park.name} park page`}
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full border border-(--map-search-border) text-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
              sheet ? "size-12" : "size-11",
            )}
          >
            <ArrowRight aria-hidden className="size-5" />
          </Link>
        </div>
      )}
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

  const label = parkFullName(park);
  const finalFocus = () => returnFocus?.() ?? true;
  const beforeDialog = () => {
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
              className="w-[300px] origin-(--transform-origin) rounded-[18px] bg-card p-4 text-card-foreground shadow-(--shadow-map-card) ring-1 ring-border outline-none duration-150 data-closed:animate-out data-closed:fill-mode-forwards data-closed:fade-out-0 data-closed:zoom-out-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95"
            >
              <ParkCardContent slug={park.slug} onBeforeDialog={beforeDialog} />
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
          <ParkCardContent slug={park.slug} variant="sheet" onBeforeDialog={beforeDialog} />
          <DrawerClose className="relative -mt-1 min-h-9 self-center rounded-full px-5 text-sm font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']">
            Close
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
