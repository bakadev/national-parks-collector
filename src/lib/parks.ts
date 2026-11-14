import { PARKS, type Park } from "@/data/parks";
import { REGIONS } from "@/data/regions";

export function getPark(slug: string): Park | undefined {
  return PARKS.find((p) => p.slug === slug);
}

/** The official name: "Zion National Park", but "National Park of American Samoa". */
export function parkFullName(park: Pick<Park, "slug" | "name">): string {
  return park.slug === "american-samoa" ? "National Park of American Samoa" : `${park.name} National Park`;
}

export function parksByRegion(): {
  region: (typeof REGIONS)[number];
  parks: Park[];
}[] {
  return REGIONS.map((region) => ({
    region,
    parks: PARKS.filter((p) => p.region === region.id),
  }));
}

/** Every state or territory that has at least one park, sorted by code. */
export function statesWithParks(): string[] {
  return [...new Set(PARKS.flatMap((p) => p.states))].sort();
}
