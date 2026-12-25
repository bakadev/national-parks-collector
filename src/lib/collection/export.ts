import { getPark, parkFullName } from "@/lib/parks";
import { WISHLIST_LABEL } from "@/lib/wishlist";
import type { Visit } from "@/lib/visits";
import type { CollectionData } from "./types";

/** The day in the reader's own time zone, as YYYY-MM-DD: sorts well, and every spreadsheet reads it. */
function localDay(iso: string): string {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** As much of the visit's date as is known: 2022-10-14, 2022-10 or 2022. */
const visitDay = ({ year, month, day }: Visit): string =>
  [year, month, day].filter((n) => n !== null).map((n) => String(n).padStart(2, "0")).join("-");

/** A note as one cell. A leading ' stops a spreadsheet running text such as "=1+1" as a formula. */
const quoted = (note: string): string =>
  note === "" ? "" : `"${/^[=+\-@\t\r]/.test(note) ? "'" : ""}${note.replaceAll('"', '""')}"`;

/**
 * The collection and wishlist as a spreadsheet file. "Date added" is the day a park was marked
 * in the app, not the day of a visit: those follow in a section of their own. Names and codes come from
 * our own list, so only notes need quoting.
 */
export function collectionCsv(data: CollectionData, visits: Record<string, readonly Visit[]> = {}): string {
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
  const trips = Object.entries(visits).flatMap(([slug, list]) => {
    const park = getPark(slug);
    return park ? list.map((v) => [parkFullName(park), visitDay(v), quoted(v.note)].join(",")) : [];
  });
  if (trips.length > 0) rows.push("", "Park,Visit date,Note", ...trips);
  // The mark at the start tells Excel the file is UTF-8, for names like Haleakalā.
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}
