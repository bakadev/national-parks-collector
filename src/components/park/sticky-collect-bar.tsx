"use client";

import { useCollectAction } from "@/components/celebration/celebration-context";
import type { Park } from "@/data/parks";
import { cn } from "@/lib/utils";
import { NpsLink } from "./nps-link";
import { npsHref } from "./park-links";

type StickyCollectBarProps = {
  park: Park;
  npsUrl?: Promise<string>;
};

/**
 * Phones only: the Collect toggle and an nps.gov icon link, pinned just above the tab bar
 * (whose height is 66px plus max(18px, safe-area inset)).
 */
export function StickyCollectBar({ park, npsUrl }: StickyCollectBarProps) {
  const { toggle, isCollected } = useCollectAction();
  const collected = isCollected(park.slug);

  return (
    <div className="fixed inset-x-0 bottom-[calc(66px+max(18px,env(safe-area-inset-bottom)))] z-30 flex gap-2.5 border-t border-border bg-card px-4 py-3 md:hidden">
      <button
        type="button"
        aria-pressed={collected}
        onClick={() => toggle(park.slug)}
        className={cn(
          "inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-full text-base font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          collected
            ? "bg-primary text-primary-foreground hover:bg-primary/90"
            : "border-2 border-primary bg-(--map-card-button) text-primary hover:bg-accent",
        )}
      >
        {collected ? "✓ Collected" : "Collect"} <span className="sr-only">{park.name}</span>
      </button>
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
