"use client";

import Link from "next/link";
import { useMemo, type MouseEvent } from "react";
import { CollectToggle } from "@/components/collect-toggle";
import { Patch } from "@/components/patch";
import { useVisits } from "@/components/visits/visits-context";
import { PARKS, type Park } from "@/data/parks";
import { useCollection } from "@/lib/collection/context";
import { useViewOnly } from "@/lib/collection/view-only";
import { visitCount } from "@/lib/visits";
import { groupParks, type GroupBy, type Show } from "./group-parks";

const EMPTY_MESSAGE: Record<Show, string> = {
  all: "No parks to show.",
  collected: "No patches yet. Collect your first park from the map, or right here.",
  wishlist: "Nothing here yet. Tap the bookmark on any park to save it.",
  not: `Every patch collected. That's all ${PARKS.length}!`,
};

/** A patch's own window on this page: its address, and how to open it without loading the page again. */
export type ParkWindow = { href(slug: string): string; open(slug: string): void };

type PatchCellProps = { park: Park; collected: boolean; viewOnly: boolean; visits: number; parkWindow?: ParkWindow };

/** One patch: a collected one opens its window, any other its park page; the toggle beneath collects it. */
function PatchCell({ park, collected, viewOnly, visits, parkWindow }: PatchCellProps) {
  const opens = collected ? parkWindow : undefined;
  const onClick = (event: MouseEvent) => {
    // Opening in a new tab or window is left to the browser.
    if (!opens || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    opens.open(park.slug);
  };
  return (
    <li className="flex min-w-0 flex-col items-center gap-1.5 md:gap-2">
      <Link
        href={opens ? opens.href(park.slug) : `/parks/${park.slug}`}
        prefetch={opens ? false : undefined}
        onClick={onClick}
        data-park-link={park.slug}
        className="group flex w-full flex-col items-center gap-1.5 rounded-xl text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:gap-2"
      >
        {/* The name below labels the link. Phones show the lg patch at md size (100×120). */}
        <span aria-hidden className="block h-[120px] w-[100px] md:h-[154px] md:w-[128px]">
          <Patch
            slug={park.slug}
            name={park.name}
            collected={collected}
            size="lg"
            className="origin-top-left transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none max-md:scale-[0.78125]"
          />
        </span>
        <span className="flex flex-col text-center text-xs leading-[1.2] font-medium md:min-h-8 md:text-[13px] md:leading-[1.25]">
          {park.name}
          {visits > 0 && (
            <>
              {" "}
              <span className="font-normal text-muted-foreground">{visitCount(visits)}</span>
            </>
          )}
        </span>
      </Link>
      {!viewOnly && <CollectToggle slug={park.slug} name={park.name} size="sm" className="mt-auto" />}
    </li>
  );
}

type PatchGridProps = {
  group: GroupBy;
  show: Show;
  /** Holds the space instead of saying it's empty. */
  pending?: boolean;
  /** Where a collected patch opens its window. Without it, every patch goes to its park page. */
  parkWindow?: ParkWindow;
};

/** All 63 patches in sections (A–Z, by region, or by recency), filtered by `show`. No Collect toggles on a shared collection. */
export function PatchGrid({ group, show, pending = false, parkWindow }: PatchGridProps) {
  const { data, collected, hydrated } = useCollection();
  const viewOnly = useViewOnly();
  const { visitsFor } = useVisits();
  const sections = useMemo(() => groupParks(data, group, show), [data, group, show]);

  if (sections.length === 0) {
    // Before the stored collection loads, an empty filter result means nothing yet: hold the space quietly.
    if (!hydrated || pending) return <div className="min-h-[220px]" />;
    return (
      <p className="flex min-h-[172px] items-center justify-center rounded-[18px] border border-dashed border-(--map-search-border) px-6 text-center text-[15px] text-muted-foreground">
        {EMPTY_MESSAGE[show]}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-[22px] md:gap-10">
      {sections.map((section) => (
        <section key={section.title ?? "all"} className="flex flex-col gap-3 md:gap-4">
          {section.title && (
            <h3 className="flex items-baseline justify-between gap-3 font-display text-xl font-semibold md:justify-start md:text-[21px]">
              {section.title}
              {section.progress && (
                <span className="font-sans text-[13px] font-semibold text-muted-foreground tabular-nums md:text-sm">
                  {section.progress}
                </span>
              )}
            </h3>
          )}
          <ul className="grid grid-cols-3 gap-x-2.5 gap-y-5 md:grid-cols-[repeat(auto-fill,minmax(136px,1fr))] md:gap-x-4 md:gap-y-[26px]">
            {section.parks.map((park) => (
              <PatchCell
                key={park.slug}
                park={park}
                collected={collected.has(park.slug)}
                viewOnly={viewOnly}
                visits={viewOnly ? 0 : visitsFor(park.slug).length}
                parkWindow={parkWindow}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
