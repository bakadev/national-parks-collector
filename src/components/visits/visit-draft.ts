import { daysInMonth, localToday, type Visit, type VisitDate, type VisitInput } from "@/lib/visits";

export type Precision = "day" | "month" | "year";
type Fields = { precision: Precision; year: number; month: number; day: number; note: string };
/** A visit being written: a new one, or an edit of `id`. All three date parts are kept, whichever are used. */
export type Draft = Fields & { id: string | null; start: Fields };

const draft = (id: string | null, start: Fields): Draft => ({ ...start, id, start });

export function newDraft(): Draft {
  const { year, month, day } = localToday();
  return draft(null, { precision: "day", year, month: month!, day: day!, note: "" });
}

export function editDraft({ id, year, month, day, note }: Visit): Draft {
  const precision = day !== null ? "day" : month !== null ? "month" : "year";
  return draft(id, { precision, year, month: month ?? 1, day: day ?? 1, note });
}

/** The draft with a change made, its day moved back when the month is now too short for it. */
export function changeDraft(d: Draft, change: Partial<Fields>): Draft {
  const next = { ...d, ...change };
  return { ...next, day: Math.min(next.day, daysInMonth(next.year, next.month)) };
}

export function draftInput({ id, precision, year, month, day, note }: Draft): VisitInput {
  const date: VisitDate = {
    year,
    month: precision === "year" ? null : month,
    day: precision === "day" ? day : null,
  };
  return { ...date, note: note.trim(), public: id === null ? false : "keep" };
}

export function isChanged(d: Draft): boolean {
  return (Object.keys(d.start) as (keyof Fields)[]).some((key) => d[key] !== d.start[key]);
}
