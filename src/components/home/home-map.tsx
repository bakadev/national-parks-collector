"use client";

import { useRef, useState } from "react";
import { MapLegend } from "@/components/map/map-legend";
import { ParkSearch } from "@/components/map/park-search";
import { SkipLink } from "@/components/skip-link";
import { USMap } from "@/components/map/us-map";
import { DESKTOP_QUERY } from "@/hooks/use-is-desktop";

/** Search, legend and map. A search pick opens that park's card on the map. */
export function HomeMap() {
  const [selected, setSelected] = useState<string | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  const pick = (slug: string) => {
    // Phones: the card is a bottom sheet, so bring the map up above it if it's out of view.
    const phone = typeof window.matchMedia === "function" && !window.matchMedia(DESKTOP_QUERY).matches;
    const map = mapRef.current;
    if (phone && map) {
      const { top } = map.getBoundingClientRect();
      if (top < 0 || top > window.innerHeight * 0.35) map.scrollIntoView({ block: "start" });
    }
    setSelected(slug);
  };

  return (
    <section aria-label="Map" className="flex flex-col gap-3.5">
      <SkipLink href="#recently-collected">Skip the map</SkipLink>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <ParkSearch onPick={pick} className="md:max-w-[420px] md:flex-[0_1_420px]" />
        <MapLegend className="max-md:hidden" />
      </div>
      <div ref={mapRef} className="scroll-mt-4">
        <USMap selected={selected} onSelectedChange={setSelected} />
      </div>
      <MapLegend className="md:hidden" />
    </section>
  );
}
