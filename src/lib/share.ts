import type { CollectionData } from "@/lib/collection/types";

/**
 * Share links: `/share?c=<code>&n=<name>`. The code is a version digit followed by a base64url
 * bit field, one bit per park in SHARE_ORDER. There is no database, so the link is the data.
 *
 * SHARE_ORDER is frozen: a park's position is its bit. Never reorder or remove entries; a new
 * park is appended at the end, whatever its name. `share.test.ts` pins the list.
 */
export const SHARE_ORDER: readonly string[] = [
  "acadia", "american-samoa", "arches", "badlands",
  "big-bend", "biscayne", "black-canyon-of-the-gunnison", "bryce-canyon",
  "canyonlands", "capitol-reef", "carlsbad-caverns", "channel-islands",
  "congaree", "crater-lake", "cuyahoga-valley", "death-valley",
  "denali", "dry-tortugas", "everglades", "gates-of-the-arctic",
  "gateway-arch", "glacier", "glacier-bay", "grand-canyon",
  "grand-teton", "great-basin", "great-sand-dunes", "great-smoky-mountains",
  "guadalupe-mountains", "haleakala", "hawaii-volcanoes", "hot-springs",
  "indiana-dunes", "isle-royale", "joshua-tree", "katmai",
  "kenai-fjords", "kings-canyon", "kobuk-valley", "lake-clark",
  "lassen-volcanic", "mammoth-cave", "mesa-verde", "mount-rainier",
  "new-river-gorge", "north-cascades", "olympic", "petrified-forest",
  "pinnacles", "redwood", "rocky-mountain", "saguaro",
  "sequoia", "shenandoah", "theodore-roosevelt", "virgin-islands",
  "voyageurs", "white-sands", "wind-cave", "wrangell-st-elias",
  "yellowstone", "yosemite", "zion",
];

const VERSION = "1";
const INDEX = new Map(SHARE_ORDER.map((slug, i) => [slug, i]));
export const SHARE_NAME_MAX = 40;
/** Where a guest's name is kept, on their device only. */
export const SHARE_NAME_KEY = "parks-collector:share-name";

/** A link that was never used, one that opens, and one its owner turned off. */
export type ShareState = "new" | "on" | "off";
/** What the owner lets the shared page show. The patches always show; `visits` is their counts and dates. */
export type ShareShow = { name: boolean; map: boolean; milestones: boolean; visits: boolean };
/** A signed-in user's share link, for their own eyes. */
export type Share = { code: string; state: ShareState; show: ShareShow };

/** Encodes the collected park slugs. Unknown slugs are ignored. */
export function encodeShare(slugs: Iterable<string>): string {
  const bytes = new Uint8Array(Math.ceil(SHARE_ORDER.length / 8));
  for (const slug of slugs) {
    const i = INDEX.get(slug);
    if (i !== undefined) bytes[i >> 3] |= 1 << (i & 7);
  }
  const b64 = btoa(String.fromCharCode(...bytes));
  return VERSION + b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The slugs in a share code, in SHARE_ORDER, or null when the code is not one of ours. */
export function decodeShare(code: string | null | undefined): string[] | null {
  if (!code || !/^1[A-Za-z0-9_-]{1,64}$/.test(code)) return null;
  let binary: string;
  try {
    binary = atob(code.slice(1).replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    return null;
  }
  // Bits past the end of SHARE_ORDER (a link from a newer version) are ignored.
  return SHARE_ORDER.filter((_, i) => i >> 3 < binary.length && (binary.charCodeAt(i >> 3) & (1 << (i & 7))) !== 0);
}

/** A display name from user input or a link: single-spaced, trimmed, at most 40 characters. */
export function cleanShareName(name: string | null | undefined): string {
  // Control characters out, whitespace runs to one space.
  const text = (name ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return [...text].slice(0, SHARE_NAME_MAX).join("").trim();
}

/** "/share?c=…" with the name when there is one. */
export function sharePath(slugs: Iterable<string>, name?: string): string {
  const params = new URLSearchParams({ c: encodeShare(slugs) });
  const clean = cleanShareName(name);
  if (clean) params.set("n", clean);
  return `/share?${params}`;
}

/** "Travis's collection", or the anonymous title. */
export function shareTitle(name: string): string {
  return name ? `${name}’s collection` : "A national parks collection";
}

/** A collection with made-up dates that keep the given order, so no real collected time travels with it. */
export function orderedCollection(slugs: readonly string[]): CollectionData {
  const base = Date.UTC(2000, 0, 1);
  return {
    version: 1,
    parks: Object.fromEntries(slugs.map((slug, i) => [slug, { collectedAt: new Date(base + i * 1000).toISOString() }])),
  };
}

/** Park slugs, collected first to last; those collected at the same moment go A–Z. */
export function parksInOrder(data: CollectionData): string[] {
  return Object.entries(data.parks)
    .sort(([a, x], [b, y]) => Date.parse(x.collectedAt) - Date.parse(y.collectedAt) || (a < b ? -1 : 1))
    .map(([slug]) => slug);
}
