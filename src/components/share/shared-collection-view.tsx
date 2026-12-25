import Link from "next/link";
import { useId } from "react";
import { PatchGrid } from "@/components/collection/patch-grid";
import { MapLegend } from "@/components/map/map-legend";
import { USMap } from "@/components/map/us-map";
import { SharedCollectionProvider } from "@/components/share/shared-collection-provider";
import { SharedMilestones } from "@/components/share/shared-milestones";
import { SharedVisits } from "@/components/share/shared-visits";
import { PARKS } from "@/data/parks";
import { statesWithParks } from "@/lib/parks";
import { orderedCollection } from "@/lib/share";
import type { SharedParkVisits } from "@/lib/shared-visits";
import { completedStates } from "@/lib/states";
import { pageWidthClass } from "@/components/page-width";
import { cn } from "@/lib/utils";

export const linkClass =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-white outline-none hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 dark:text-primary-foreground";

/**
 * A shared collection: heading, counts, map, milestones, visits and patches. Used by /share and /c/[code].
 * `parks` runs collected first to last; no collected dates come with it.
 */
export function SharedCollectionView({
  title,
  parks,
  show = { map: true, milestones: true },
  visits = [],
}: {
  title: string;
  parks: readonly string[];
  show?: { map: boolean; milestones: boolean };
  /** Already only what may be shown. A guest's link never has any. */
  visits?: readonly SharedParkVisits[];
}) {
  const patchesId = useId();
  const states = completedStates(new Set(parks)).length;
  const percent = Math.round((parks.length / PARKS.length) * 100);

  return (
    <div className={cn(pageWidthClass, "flex flex-col gap-[22px] px-4 pt-[18px] pb-6 md:gap-10 md:px-6 md:pt-8 md:pb-16")}>
      <section className="flex flex-col gap-3 md:gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-semibold tracking-[0.12em] text-accent-text uppercase">Shared collection</p>
          <h1 className="font-display text-[30px] leading-[1.05] font-semibold break-words md:text-5xl">{title}</h1>
        </div>
        <p className="text-[15px] font-medium tabular-nums md:text-lg">
          {parks.length} of {PARKS.length} parks
          <span className="text-muted-foreground">
            {" "}
            · {states} of {statesWithParks().length} states complete
          </span>
        </p>
        <div
          role="progressbar"
          aria-label="Parks collected"
          aria-valuemin={0}
          aria-valuemax={PARKS.length}
          aria-valuenow={parks.length}
          className="h-2.5 w-full max-w-[560px] overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-sunset" style={{ width: `${Math.max(percent, 2)}%` }} />
        </div>
      </section>

      <SharedCollectionProvider slugs={parks}>
        {show.map && (
          <section aria-label="Map" className="flex flex-col gap-3.5">
            <MapLegend wishlist={false} className="max-md:hidden md:self-end" />
            <USMap />
            <MapLegend wishlist={false} className="md:hidden" />
          </section>
        )}

        {show.milestones && <SharedMilestones data={orderedCollection(parks)} />}

        <SharedVisits visits={visits} />

        <section aria-labelledby={patchesId} className="flex flex-col gap-3 md:gap-[18px]">
          <h2
            id={patchesId}
            className="font-display text-xl font-semibold md:text-[26px] md:tracking-[0.02em]"
          >
            Patches
          </h2>
          <PatchGrid group="region" show="collected" />
        </section>
      </SharedCollectionProvider>

      <section className="flex flex-col items-center gap-3 rounded-[18px] border border-border bg-card px-6 py-8 text-center">
        <h2 className="font-display text-xl font-semibold md:text-[26px]">Start your own collection</h2>
        <p className="max-w-[46ch] text-[15px] text-muted-foreground">
          Mark off the 63 U.S. National Parks as you visit them and earn a patch for each one.
        </p>
        <Link href="/" className={linkClass}>
          Open the map
        </Link>
      </section>
    </div>
  );
}
