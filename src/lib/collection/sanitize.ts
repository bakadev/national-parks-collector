import { getPark } from "@/lib/parks";
import { EMPTY_COLLECTION, type CollectionData } from "./types";

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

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
    const at = entry.collectedAt;
    const valid = typeof at === "string" && !Number.isNaN(new Date(at).getTime());
    parks[slug] = { collectedAt: valid ? at : new Date(0).toISOString() };
  }
  return { data: { version: 1, parks }, dropped };
}
