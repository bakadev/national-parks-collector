import { getPark } from "@/lib/parks";
import { EMPTY_COLLECTION, withWishlist, type CollectionData } from "./types";

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The stored date, or the epoch when it isn't one. */
const validDate = (at: unknown): string =>
  typeof at === "string" && !Number.isNaN(new Date(at).getTime()) ? at : new Date(0).toISOString();

/** Coerce untrusted input into valid CollectionData. Never throws. */
export function sanitizeCollection(raw: unknown): { data: CollectionData; dropped: string[] } {
  if (!isRecord(raw) || raw.version !== 1 || !isRecord(raw.parks)) {
    return { data: EMPTY_COLLECTION, dropped: [] };
  }
  const parks: CollectionData["parks"] = {};
  const dropped: string[] = [];
  for (const [slug, entry] of Object.entries(raw.parks)) {
    if (!getPark(slug) || !isRecord(entry)) {
      dropped.push(slug);
      continue;
    }
    parks[slug] = { collectedAt: validDate(entry.collectedAt) };
  }
  const wishlist: NonNullable<CollectionData["wishlist"]> = {};
  for (const [slug, entry] of Object.entries(isRecord(raw.wishlist) ? raw.wishlist : {})) {
    // A collected park is never also on the list.
    if (getPark(slug) && isRecord(entry) && !(slug in parks)) wishlist[slug] = { addedAt: validDate(entry.addedAt) };
  }
  return { data: withWishlist(parks, wishlist), dropped };
}
