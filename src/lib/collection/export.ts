import { getPark, parkFullName } from "@/lib/parks";
import { WISHLIST_LABEL } from "@/lib/wishlist";
import type { CollectionData } from "./types";

/** The day in the reader's own time zone, as YYYY-MM-DD: sorts well, and every spreadsheet reads it. */
function localDay(iso: string): string {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/**
 * The collection and wishlist as a spreadsheet file. "Date added" is the day a park was marked
 * in the app, not the day of a visit. Names and codes come from our own list, so nothing needs quoting.
 */
export function collectionCsv(data: CollectionData): string {
  const list = (label: string, entries: [slug: string, at: string][]) =>
    entries
      .sort(([, a], [, b]) => Date.parse(a) - Date.parse(b))
      .flatMap(([slug, at]) => {
        const park = getPark(slug);
        return park ? [[parkFullName(park), park.states.join(" "), label, localDay(at)].join(",")] : [];
      });
  const rows = [
    "Park,State,List,Date added",
    ...list("Collected", Object.entries(data.parks).map(([slug, p]) => [slug, p.collectedAt])),
    ...list(WISHLIST_LABEL, Object.entries(data.wishlist ?? {}).map(([slug, p]) => [slug, p.addedAt])),
  ];
  // The mark at the start tells Excel the file is UTF-8, for names like Haleakalā.
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}
