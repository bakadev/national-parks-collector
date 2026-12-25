import { PARKS, type Park } from "@/data/parks";
import type { CollectionData } from "@/lib/collection/types";
import { parksByRegion } from "@/lib/parks";
import { WISHLIST_LABEL } from "@/lib/wishlist";

export type GroupBy = "az" | "region" | "recent";
export type Show = "all" | "collected" | "not" | "wishlist";

export type ParkSection = { title: string | null; progress: string | null; parks: Park[] };

const GROUP_BYS: readonly GroupBy[] = ["az", "region", "recent"];
const SHOWS: readonly Show[] = ["all", "collected", "not", "wishlist"];

/** Query values outside the known set fall back to the defaults (az / all). */
export const parseGroupBy = (value: string | null): GroupBy =>
  GROUP_BYS.includes(value as GroupBy) ? (value as GroupBy) : "az";
/** Only a signed-in person has a wishlist, so for anyone else that filter is All too. */
export const parseShow = (value: string | null, signedIn: boolean): Show =>
  SHOWS.includes(value as Show) && (value !== "wishlist" || signedIn) ? (value as Show) : "all";

const byName = (a: Park, b: Park) => a.name.localeCompare(b.name, "en");
const plural = (n: number) => `${n} ${n === 1 ? "park" : "parks"}`;

/**
 * The patch grid's sections. `show` filters within each section and empty sections are dropped
 * (an untitled A–Z section too, so an empty result is `[]`).
 */
export function groupParks(data: CollectionData, groupBy: GroupBy, show: Show): ParkSection[] {
  const has = (p: Park) => p.slug in data.parks;
  const keep = (p: Park) => {
    if (show === "all") return true;
    if (show === "wishlist") return p.slug in (data.wishlist ?? {});
    return has(p) === (show === "collected");
  };

  let sections: ParkSection[];
  if (groupBy === "region") {
    sections = parksByRegion().map(({ region, parks }) => ({
      title: region.label,
      progress: `${parks.filter(has).length} of ${parks.length}`,
      parks: parks.filter(keep),
    }));
  } else if (groupBy === "recent" && show === "wishlist") {
    const time = (p: Park) => Date.parse(data.wishlist?.[p.slug]?.addedAt ?? "");
    const listed = PARKS.filter(keep).sort((a, b) => time(b) - time(a) || byName(a, b));
    sections = [{ title: `${WISHLIST_LABEL}, newest first`, progress: plural(listed.length), parks: listed }];
  } else if (groupBy === "recent") {
    const time = (p: Park) => Date.parse(data.parks[p.slug].collectedAt);
    const collected = PARKS.filter(has).sort((a, b) => time(b) - time(a) || byName(a, b));
    const rest = PARKS.filter((p) => !has(p)).sort(byName);
    sections = [
      { title: "Collected, newest first", progress: plural(collected.length), parks: collected.filter(keep) },
      { title: "Not yet collected", progress: plural(rest.length), parks: rest.filter(keep) },
    ];
  } else {
    sections = [{ title: null, progress: null, parks: [...PARKS].sort(byName).filter(keep) }];
  }
  return sections.filter((s) => s.parks.length > 0);
}
