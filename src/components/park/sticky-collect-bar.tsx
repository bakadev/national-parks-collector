"use client";

import { CollectToggle } from "@/components/collect-toggle";
import { WishlistToggle } from "@/components/wishlist/wishlist-toggle";
import type { Park } from "@/data/parks";
import { NpsLink } from "./nps-link";
import { npsHref } from "./park-links";

type StickyCollectBarProps = {
  park: Park;
  npsUrl?: Promise<string>;
};

/**
 * Phones only: the Collect toggle, the wishlist bookmark and an nps.gov icon link, pinned just above the tab bar
 * (whose height is 66px plus max(18px, safe-area inset)).
 */
export function StickyCollectBar({ park, npsUrl }: StickyCollectBarProps) {
  return (
    <div data-sticky-bar className="fixed inset-x-0 bottom-[calc(66px+max(18px,env(safe-area-inset-bottom)))] z-30 flex gap-2.5 border-t border-border bg-card px-4 py-3 md:hidden">
      <CollectToggle slug={park.slug} name={park.name} className="flex-1" />
      <WishlistToggle slug={park.slug} name={park.name} variant="icon" className="size-12 border" />
      <NpsLink
        fallback={npsHref(park)}
        href={npsUrl}
        aria-label="Open on nps.gov"
        className="flex size-12 shrink-0 items-center justify-center rounded-full border border-(--map-search-border) text-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <svg
          aria-hidden
          width={20}
          height={20}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 4h6v6" />
          <path d="M20 4l-9 9" />
          <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
        </svg>
      </NpsLink>
    </div>
  );
}
