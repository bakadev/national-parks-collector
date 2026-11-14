import type { Park } from "@/data/parks";

export type MapRegionId = "lower48" | "ak" | "hi" | "as" | "vi";

// Which inset (or the lower-48 map) a park is drawn in, by its first listed state.
export function pinRegion(park: Park): MapRegionId {
  const s = park.states[0];
  if (s === "AK") return "ak";
  if (s === "HI") return "hi";
  if (s === "AS") return "as";
  if (s === "VI") return "vi";
  return "lower48";
}
