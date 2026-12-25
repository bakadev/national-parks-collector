/** As much of a date as someone remembers. A day never comes without its month. */
export type VisitDate = { year: number; month: number | null; day: number | null };
/** One trip to a collected park, for its owner's eyes. What others may see is built by `sharedVisits`. */
export type Visit = VisitDate & {
  id: string;
  note: string;
  /** The note is on the shared page. */
  public: boolean;
};
/** "keep" leaves the choice as the server has it, so an out-of-date copy can't publish a note again. */
export type VisitInput = VisitDate & { note: string; public: boolean | "keep" };

export const VISIT_NOTE_MAX = 500;
export const VISITS_PER_PARK = 200;
export const VISIT_FIRST_YEAR = 1900;

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Characters as a reader counts them, so an emoji isn't two. */
export const noteLength = (note: string): number => [...note].length;

/** The date as a number that sorts; a missing part counts as its earliest (0). */
const rank = ({ year, month, day }: VisitDate): number => year * 10_000 + (month ?? 0) * 100 + (day ?? 0);

/** True once any of the date has begun: this year counts, although it isn't over. */
export function hasBegun(date: VisitDate, today: VisitDate): boolean {
  return rank({ ...date, month: date.month ?? 1, day: date.day ?? 1 }) <= rank(today);
}

const whole = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

/** Untrusted input as a visit, or null when any of it is wrong. */
export function parseVisit(raw: unknown, today: VisitDate): VisitInput | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { year, month: m, day: d, note: n, public: p = false } = raw as Record<string, unknown>;
  const month = m ?? null;
  const day = d ?? null;
  const text = n ?? "";
  if (!whole(year, VISIT_FIRST_YEAR, today.year)) return null;
  if (month !== null && !whole(month, 1, 12)) return null;
  if (day !== null && (month === null || !whole(day, 1, daysInMonth(year, month)))) return null;
  // Postgres text can't hold a NUL.
  if (typeof text !== "string" || text.includes("\u0000")) return null;
  const note = text.replace(/\r\n?/g, "\n").trim();
  if (noteLength(note) > VISIT_NOTE_MAX) return null;
  if (typeof p !== "boolean" && p !== "keep") return null;
  const visit: VisitInput = { year, month, day, note, public: note !== "" && p };
  return hasBegun(visit, today) ? visit : null;
}

/** The day where this person is. */
export function localToday(now: Date = new Date()): VisitDate {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

/** The day in the time zone furthest ahead (UTC+14), so the server never refuses anyone's today. */
export function furthestToday(now: Date = new Date()): VisitDate {
  const ahead = new Date(now.getTime() + 14 * 60 * 60 * 1000);
  return { year: ahead.getUTCFullYear(), month: ahead.getUTCMonth() + 1, day: ahead.getUTCDate() };
}

/** Newest first; within a year or month, a vaguer date comes last. */
export function sortVisits(visits: readonly Visit[]): Visit[] {
  return [...visits].sort((a, b) => rank(b) - rank(a));
}

/** "October 14, 2022", "April 2019" or "2017". */
export function visitDateLabel({ year, month, day }: VisitDate): string {
  if (month === null) return String(year);
  return day === null ? `${MONTHS[month - 1]} ${year}` : `${MONTHS[month - 1]} ${day}, ${year}`;
}

export const visitCount = (n: number): string => `${n} ${n === 1 ? "visit" : "visits"}`;

/** "3 visits, first in 2014". */
export function visitSummary(visits: readonly Visit[]): string {
  if (visits.length === 0) return "No visits recorded";
  const first = Math.min(...visits.map((v) => v.year));
  return `${visitCount(visits.length)}, ${visits.length === 1 ? "" : "first "}in ${first}`;
}
