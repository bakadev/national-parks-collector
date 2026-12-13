import type { NpsHoursException, NpsWeekHours } from "./types";

const DAYS = [
  ["monday", "Mon"],
  ["tuesday", "Tue"],
  ["wednesday", "Wed"],
  ["thursday", "Thu"],
  ["friday", "Fri"],
  ["saturday", "Sat"],
  ["sunday", "Sun"],
] as const;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Open 24 hours", "Closed", or compact runs like "Mon–Fri 9:00AM - 5:00PM · Sat–Sun Closed". Null if week is null or any day is blank. */
export function summarizeWeek(week: NpsWeekHours | null): string | null {
  if (!week) return null;
  const values = DAYS.map(([key]) => week[key].trim());
  if (values.some((v) => v === "")) return null;
  if (values.every((v) => v.toLowerCase() === "all day")) return "Open 24 hours";
  if (values.every((v) => v.toLowerCase() === "closed")) return "Closed";

  const runs: string[] = [];
  let start = 0;
  for (let i = 1; i <= values.length; i++) {
    if (i < values.length && values[i] === values[start]) continue;
    const first = DAYS[start][1];
    const last = DAYS[i - 1][1];
    runs.push(`${first === last ? first : `${first}–${last}`} ${values[start]}`);
    start = i;
  }
  return runs.join(" · ");
}

function parseDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
}

const HONOLULU_DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "Pacific/Honolulu",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Today as YYYY-MM-DD in Honolulu, the latest US time zone with parks apart from American Samoa
 * (ruling R8), so an hours exception never drops off before its last day is over in any park's zone.
 */
export function parkToday(now: Date = new Date()): string {
  const parts = HONOLULU_DATE.formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Exceptions with endDate >= today (YYYY-MM-DD compare), sorted by startDate, max 3; unparseable dates dropped. */
export function upcomingExceptions(list: NpsHoursException[], today: string): NpsHoursException[] {
  return list
    .filter((e) => parseDate(e.startDate) && parseDate(e.endDate) && e.endDate >= today)
    .sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0))
    .slice(0, 3);
}

/** "May 22 – Sep 7, 2027", or "Dec 24, 2026" for a one-day range; omits the first year when both years match. */
export function formatDateRange(start: string, end: string): string {
  const s = parseDate(start);
  const e = parseDate(end);
  if (!s || !e) return start === end ? start : `${start} – ${end}`;
  const md = (d: Date) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  const full = (d: Date) => `${md(d)}, ${d.getUTCFullYear()}`;
  if (start === end) return full(e);
  if (s.getUTCFullYear() === e.getUTCFullYear()) return `${md(s)} – ${full(e)}`;
  return `${full(s)} – ${full(e)}`;
}
