export type RegionId =
  | "alaska"
  | "pacific"
  | "southwest"
  | "rockies"
  | "midwest"
  | "southeast"
  | "northeast"
  | "islands";

export const REGIONS: { id: RegionId; label: string }[] = [
  { id: "alaska", label: "Alaska" },
  { id: "pacific", label: "Pacific West" },
  { id: "southwest", label: "Southwest" },
  { id: "rockies", label: "Rocky Mountains" },
  { id: "midwest", label: "Midwest & Plains" },
  { id: "southeast", label: "Southeast" },
  { id: "northeast", label: "Northeast & Mid-Atlantic" },
  { id: "islands", label: "Islands" },
];
