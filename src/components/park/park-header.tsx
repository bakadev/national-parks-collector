"use client";

import { useCollectAction } from "@/components/celebration/celebration-context";
import { Patch } from "@/components/patch";
import type { Park } from "@/data/parks";
import { REGIONS, type RegionId } from "@/data/regions";
import { STATE_NAMES } from "@/data/states";
import { cn } from "@/lib/utils";
import { NpsLink } from "./nps-link";
import { mapsHref, npsHref } from "./park-links";

/** One-word region names for the phone stat row, where the full labels don't fit a third of 390px. */
const REGION_SHORT: Record<RegionId, string> = {
  alaska: "Alaska",
  pacific: "Pacific",
  southwest: "Southwest",
  rockies: "Rockies",
  midwest: "Midwest",
  southeast: "Southeast",
  northeast: "Northeast",
  islands: "Islands",
};

const linkClass =
  "inline-flex min-h-11 items-center rounded-md px-1.5 text-sm font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50";

export function stateLine(states: readonly string[]): string {
  return states.map((s) => STATE_NAMES[s] ?? s).join(" · ");
}

type ParkHeaderProps = {
  park: Park;
  /** The NPS details URL once the server has it (see `NpsLink`). */
  npsUrl?: Promise<string>;
};

/**
 * The park's patch and manifest facts. Desktop: the board's header card with the Collect toggle
 * and links. Phones: the centred patch header and the 3-stat row (Collect lives in the sticky bar).
 */
export function ParkHeader({ park, npsUrl }: ParkHeaderProps) {
  const { toggle, isCollected } = useCollectAction();
  const collected = isCollected(park.slug);
  const region = REGIONS.find((r) => r.id === park.region)?.label ?? park.region;
  const acres = park.acres.toLocaleString("en-US");

  return (
    <>
      <section
        aria-label={`${park.name} National Park`}
        className="flex flex-col items-center gap-3.5 text-center md:flex-row md:flex-wrap md:gap-9 md:rounded-[20px] md:border md:border-border md:bg-(--park-surface) md:p-8 md:text-left"
      >
        {/* Phones show the xl patch at 150×180, the board's size. */}
        <div className="h-[180px] w-[150px] shrink-0 md:h-[228px] md:w-[190px]">
          <Patch
            slug={park.slug}
            name={park.name}
            collected={collected}
            size="xl"
            className="origin-top-left max-md:scale-[0.789474]"
          />
        </div>
        <div className="flex min-w-0 flex-col items-center gap-1 md:flex-[1_1_320px] md:items-start md:gap-3.5">
          <h1 className="font-display text-[30px] leading-[1.1] font-semibold text-balance md:text-[52px] md:leading-[1.02] md:tracking-[0.01em]">
            {park.name} National Park
          </h1>
          <p className="text-[15px] text-muted-foreground md:order-first md:text-[13px] md:font-semibold md:tracking-[0.12em] md:text-accent-text md:uppercase">
            {stateLine(park.states)}
          </p>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-[15px] text-muted-foreground max-md:hidden">
            <span>Established {park.established}</span>
            <span aria-hidden>·</span>
            <span>{acres} acres</span>
            <span aria-hidden>·</span>
            <span>{region}</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 md:pt-1.5">
            <button
              type="button"
              aria-pressed={collected}
              onClick={() => toggle(park.slug)}
              className={cn(
                "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full px-[22px] text-base font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-md:hidden",
                collected
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "border-2 border-primary bg-(--map-card-button) text-primary hover:bg-accent",
              )}
            >
              {collected ? "✓ Collected" : "Collect"} <span className="sr-only">{park.name}</span>
            </button>
            <NpsLink fallback={npsHref(park)} href={npsUrl} className={cn(linkClass, "max-md:hidden")}>
              nps.gov ↗
            </NpsLink>
            <a href={mapsHref(park)} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Open in Google Maps ↗
            </a>
          </div>
        </div>
      </section>

      <dl className="grid grid-cols-3 rounded-2xl border border-border bg-(--park-surface) px-1.5 py-3.5 md:hidden">
        <Stat value={String(park.established)} label="Established" />
        <Stat value={acres} label="acres" divided />
        <Stat value={REGION_SHORT[park.region]} label="Region" />
      </dl>
    </>
  );
}

function Stat({ value, label, divided }: { value: string; label: string; divided?: boolean }) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center gap-0.5 px-1",
        divided && "border-x border-(--park-stat-divider)",
      )}
    >
      <dt className="order-last text-xs text-muted-foreground">{label}</dt>
      <dd className="font-display text-[22px] leading-tight font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
