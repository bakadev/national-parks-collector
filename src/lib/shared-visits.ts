import { getPark } from "./parks";
import { sortVisits, visitDateLabel, visitSummary, type Visit } from "./visits";

/** All of a park's visits that others may ever receive. Everything in it is shown; nothing is sent to be hidden. */
export type SharedParkVisits = {
  slug: string;
  /** "3 visits, first in 2014", or null while counts and dates are off. */
  summary: string | null;
  /** Public notes, newest first. `date` has the month and year at most, and is null while dates are off. */
  notes: { text: string; date: string | null }[];
};

/**
 * What a recipient gets of someone's visits. The live page and the owner's preview both come from here,
 * so they can't differ. Parks go A–Z: any other order would hint at dates that are switched off.
 */
export function sharedVisits(visits: Record<string, readonly Visit[]>, showDates: boolean): SharedParkVisits[] {
  return Object.entries(visits)
    .flatMap(([slug, list]) => {
      const park = getPark(slug);
      return park && list.length > 0 ? [{ name: park.name, slug, list }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map(({ slug, list }) => ({
      slug,
      summary: showDates ? visitSummary(list) : null,
      notes: sortVisits(list)
        .filter((v) => v.public && v.note !== "")
        .map((v) => ({ text: v.note, date: showDates ? visitDateLabel({ ...v, day: null }) : null })),
    }))
    .filter((park) => park.summary !== null || park.notes.length > 0);
}
