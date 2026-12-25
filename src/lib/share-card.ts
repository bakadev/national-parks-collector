import { MILESTONES, type MilestoneId } from "@/data/milestones";
import { PARKS } from "@/data/parks";
import { STATE_NAMES } from "@/data/states";
import { milestoneProgress } from "@/lib/milestones";
import { getPark, statesWithParks } from "@/lib/parks";
import { orderedCollection, shareTitle } from "@/lib/share";
import { completedStates } from "@/lib/states";

/** What a share shows off. It changes the card's picture and words, never the page behind the link. */
export type Feature =
  | { kind: "all" }
  | { kind: "park"; slug: string }
  | { kind: "badge"; id: MilestoneId }
  | { kind: "state"; code: string };

export type CardStyle = "art" | "map" | "green";
export type CardSize = "card" | "square" | "tall";

export const CARD_SIZES: Record<CardSize, { width: number; height: number }> = {
  card: { width: 1200, height: 630 },
  square: { width: 1080, height: 1080 },
  tall: { width: 1080, height: 1920 },
};

const ALL: Feature = { kind: "all" };

/** Everything that decides how a picture looks. */
export type CardInput = {
  /** Collected first to last. */
  parks: readonly string[];
  /** False for a guest, whose link carries no order: their patches go A–Z. */
  ordered: boolean;
  name: string | null;
  feature: Feature;
  style: CardStyle;
  size: CardSize;
};

/** A guest's card: always the whole collection in the first style. */
export function guestCard(parks: readonly string[], name: string): CardInput {
  return { parks: [...parks].sort(), ordered: false, name: name || null, feature: ALL, style: "art", size: "card" };
}

/** Reads a link's `f`. The kind is spelled out because "ak" is both a badge and a state. Unknown means everything. */
export function parseFeature(f: string | null | undefined): Feature {
  const [, kind, id] = /^(park|badge|state)-([a-z0-9-]+)$/.exec(f ?? "") ?? [];
  if (kind === "park" && getPark(id)) return { kind, slug: id };
  if (kind === "badge") {
    const milestone = MILESTONES.find((m) => m.id === id);
    if (milestone) return { kind, id: milestone.id };
  }
  if (kind === "state" && statesWithParks().includes(id.toUpperCase())) return { kind, code: id.toUpperCase() };
  return ALL;
}

export function parseStyle(s: string | null | undefined): CardStyle {
  return s === "map" || s === "green" ? s : "art";
}

/** The feature as a link's `f`, or null for everything. */
export function featureParam(f: Feature): string | null {
  switch (f.kind) {
    case "all":
      return null;
    case "park":
      return `park-${f.slug}`;
    case "badge":
      return `badge-${f.id}`;
    case "state":
      return `state-${f.code.toLowerCase()}`;
  }
}

/** The feature if these parks have earned it, else everything. */
export function earnedFeature(f: Feature, parks: readonly string[]): Feature {
  if (f.kind === "park") return parks.includes(f.slug) ? f : ALL;
  if (f.kind === "state") return completedStates(new Set(parks)).includes(f.code) ? f : ALL;
  if (f.kind === "badge") {
    const milestone = MILESTONES.find((m) => m.id === f.id);
    return milestone && milestoneProgress(milestone, orderedCollection(parks)).unlocked ? f : ALL;
  }
  return f;
}

/** The end of a share link: "" for everything in the first style. */
export function shareEnding(f: Feature, s: CardStyle): string {
  const params = new URLSearchParams();
  const feature = featureParam(f);
  if (feature) params.set("f", feature);
  if (s !== "art") params.set("s", s);
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** A short name for a downloaded file: "zion", "mighty-5", "utah" or "my". */
export function featureName(f: Feature): string {
  if (f.kind === "all") return "my";
  if (f.kind === "park") return f.slug;
  const name = f.kind === "badge" ? MILESTONES.find((m) => m.id === f.id)?.name : STATE_NAMES[f.code];
  return (name ?? "my").toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/** The title and description a message app shows with the picture. */
export function cardWords(
  f: Feature,
  name: string | null,
  parks: readonly string[],
): { title: string; description: string } {
  const by = name ? ` by ${name}` : "";
  const description = `${parks.length} of ${PARKS.length} national parks`;
  switch (f.kind) {
    case "park":
      return { title: `${getPark(f.slug)?.name ?? f.slug}, collected${by}`, description };
    case "badge":
      return { title: `${MILESTONES.find((m) => m.id === f.id)?.name ?? f.id}, earned${by}`, description };
    case "state":
      return { title: `${STATE_NAMES[f.code] ?? f.code} complete${name ? `, by ${name}` : ""}`, description };
    case "all":
      return { title: shareTitle(name ?? ""), description };
  }
}
