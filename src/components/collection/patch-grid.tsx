"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useCollectAction } from "@/components/celebration/celebration-context";
import { Patch } from "@/components/patch";
import type { Park } from "@/data/parks";
import { useCollection } from "@/lib/collection/context";
import { cn } from "@/lib/utils";
import { groupParks, type GroupBy, type Show } from "./group-parks";

const EMPTY_MESSAGE: Record<Show, string> = {
  all: "No parks to show.",
  collected: "No patches yet. Collect your first park from the map, or right here.",
  not: "Every patch collected. That's all 63!",
};

/** One patch: the patch and name link to the park page; the toggle beneath collects it. */
function PatchCell({ park, collected }: { park: Park; collected: boolean }) {
  const { toggle } = useCollectAction();

  return (
    <li className="flex min-w-0 flex-col items-center gap-1.5 md:gap-2">
      <Link
        href={`/parks/${park.slug}`}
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
        <span className="text-center text-xs leading-[1.2] font-medium md:min-h-8 md:text-[13px] md:leading-[1.25]">
          {park.name}
        </span>
      </Link>
      <button
        type="button"
        aria-pressed={collected}
        onClick={() => toggle(park.slug)}
        className={cn(
          "mt-auto inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          collected
            ? "bg-primary text-primary-foreground hover:bg-primary/90"
            : "border-[1.5px] border-primary bg-transparent text-primary hover:bg-accent",
        )}
      >
        {collected ? "✓ Collected" : "Collect"}{" "}
        <span className="sr-only">{park.name}</span>
      </button>
    </li>
  );
}

type PatchGridProps = { group: GroupBy; show: Show };

/** All 63 patches in sections (A–Z, by region, or by recency), filtered by `show`. */
export function PatchGrid({ group, show }: PatchGridProps) {
  const { data, collected, hydrated } = useCollection();
  const sections = useMemo(() => groupParks(data, group, show), [data, group, show]);

  if (sections.length === 0) {
    // Before the stored collection loads, an empty filter result means nothing yet: hold the space quietly.
    if (!hydrated) return <div className="min-h-[220px]" />;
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
              <PatchCell key={park.slug} park={park} collected={collected.has(park.slug)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
