"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Patch } from "@/components/patch";
import { useCollection } from "@/lib/collection/context";
import { getPark } from "@/lib/parks";
import type { Park } from "@/data/parks";

const LIMIT = 8;

/** The newest patches, as a strip that scrolls sideways on phones. */
export function RecentlyCollected() {
  const { data } = useCollection();

  const recent = useMemo(
    () =>
      Object.entries(data.parks)
        .map(([slug, { collectedAt }]) => {
          const at = Date.parse(collectedAt);
          // An unparsable date counts as the oldest.
          return { park: getPark(slug), slug, at: Number.isNaN(at) ? -Infinity : at };
        })
        .filter((e): e is typeof e & { park: Park } => e.park !== undefined)
        // Newest first; equal (or both unparsable) dates fall back to slug order.
        .sort((a, b) => (a.at === b.at ? a.slug.localeCompare(b.slug) : a.at > b.at ? -1 : 1))
        .slice(0, LIMIT)
        .map((e) => e.park),
    [data],
  );

  return (
    <section id="recently-collected" tabIndex={-1} aria-labelledby="recent-title" className="flex flex-col gap-3.5 outline-none max-md:mt-4 md:gap-[18px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="recent-title" className="font-display text-[22px] font-semibold tracking-[0.02em] md:text-[26px]">
          Recently collected
        </h2>
        <Link
          href="/collection"
          className="-my-2 inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          See all patches →
        </Link>
      </div>

      {/* Same height either way, so the strip doesn't jump when the stored collection loads. */}
      {recent.length === 0 ? (
        <p className="flex min-h-[172px] items-center justify-center rounded-[18px] border border-dashed border-(--map-search-border) px-6 text-center text-[15px] text-muted-foreground">
          Collect your first park from the map or search.
        </p>
      ) : (
        <ul
          aria-labelledby="recent-title"
          className="-mx-4 flex min-h-[172px] gap-[22px] overflow-x-auto px-4 pt-1 pb-2.5 md:mx-0 md:px-0.5"
        >
          {recent.map((park) => (
            <li key={park.slug} className="flex-none">
              <Link
                href={`/parks/${park.slug}`}
                className="group flex w-[108px] flex-col items-center gap-2 rounded-xl text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {/* The name below labels the link. */}
                <span aria-hidden>
                  <Patch
                    slug={park.slug}
                    name={park.name}
                    collected
                    size="md"
                    className="transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                  />
                </span>
                <span className="text-center text-[13px] leading-snug text-muted-foreground group-hover:text-foreground">
                  {park.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
