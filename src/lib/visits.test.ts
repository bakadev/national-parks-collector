import { describe, expect, it } from "vitest";
import {
  furthestToday,
  localToday,
  parseVisit,
  sortVisits,
  visitCount,
  visitDateLabel,
  visitSummary,
  type Visit,
} from "./visits";

const TODAY = { year: 2026, month: 12, day: 24 };
const parse = (raw: unknown) => parseVisit(raw, TODAY);
const visit = (id: string, year: number, month: number | null = null, day: number | null = null): Visit => ({
  id,
  year,
  month,
  day,
  note: "",
  public: false,
});

describe("parseVisit", () => {
  it("accepts a full date, a month and a year", () => {
    expect(parse({ year: 2024, month: 2, day: 29 })).toEqual({ year: 2024, month: 2, day: 29, note: "", public: false });
    expect(parse({ year: 2024, month: 2 })).toEqual({ year: 2024, month: 2, day: null, note: "", public: false });
    expect(parse({ year: 1900, month: null, day: null })).toEqual({ year: 1900, month: null, day: null, note: "", public: false });
  });

  it("trims the note's ends and keeps its line breaks", () => {
    expect(parse({ year: 2024, note: "  One\n\ntwo \n" })?.note).toBe("One\n\ntwo");
    expect(parse({ year: 2024, note: "One\r\ntwo" })?.note).toBe("One\ntwo");
  });

  it("counts a note's characters as a reader does", () => {
    expect(parse({ year: 2024, note: "🏔".repeat(500) })).not.toBeNull();
    expect(parse({ year: 2024, note: "a".repeat(501) })).toBeNull();
  });

  it.each([
    ["before 1900", { year: 1899 }],
    ["a day without a month", { year: 2024, day: 3 }],
    ["a day that doesn't exist", { year: 2023, month: 2, day: 29 }],
    ["month 13", { year: 2023, month: 13 }],
    ["month 0", { year: 2023, month: 0 }],
    ["day 0", { year: 2023, month: 1, day: 0 }],
    ["half a year", { year: 2024.5 }],
    ["a year as text", { year: "2024" }],
    ["a note that isn't text", { year: 2024, note: 5 }],
    ["a note the database can't hold", { year: 2024, note: "a\u0000b" }],
    ["nothing", null],
    ["a list", [2024]],
  ])("refuses %s", (_, raw) => expect(parse(raw)).toBeNull());

  it("is private unless it asks not to be, and always without a note", () => {
    const base = { year: 2022, note: "Gold" };
    expect(parse(base)?.public).toBe(false); // from a tab older than the choice
    expect(parse({ ...base, public: true })?.public).toBe(true);
    expect(parse({ ...base, public: "keep" })?.public).toBe("keep");
    expect(parse({ ...base, note: "  ", public: true })?.public).toBe(false);
    expect(parse({ ...base, note: "", public: "keep" })?.public).toBe(false);
    expect(parse({ ...base, public: "yes" })).toBeNull();
  });

  it("allows anything that has begun, and nothing that hasn't", () => {
    expect(parse({ year: 2026, month: 12, day: 24 })).not.toBeNull();
    expect(parse({ year: 2026, month: 12 })).not.toBeNull();
    expect(parse({ year: 2026 })).not.toBeNull();
    expect(parse({ year: 2026, month: 12, day: 25 })).toBeNull();
    expect(parse({ year: 2027, month: 1 })).toBeNull();
    expect(parse({ year: 2027 })).toBeNull();
  });
});

describe("today", () => {
  it("is the person's own day in the browser", () => {
    expect(localToday(new Date(2026, 11, 24, 23, 59))).toEqual(TODAY);
  });

  it("is the furthest-ahead time zone's day on the server", () => {
    expect(furthestToday(new Date("2026-12-24T09:00:00Z"))).toEqual(TODAY);
    expect(furthestToday(new Date("2026-12-24T11:00:00Z"))).toEqual({ ...TODAY, day: 25 });
  });
});

describe("sortVisits", () => {
  it("puts the newest first, and a vaguer date after the exact ones it covers", () => {
    const mixed = [visit("e", 2014), visit("b", 2022, 10), visit("d", 2019, 4), visit("a", 2022, 10, 14), visit("c", 2022)];
    expect(sortVisits(mixed).map((v) => v.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(mixed[0].id).toBe("e");
  });

  it("keeps equal dates in the order they came", () => {
    expect(sortVisits([visit("x", 2020), visit("y", 2020)]).map((v) => v.id)).toEqual(["x", "y"]);
  });
});

describe("words", () => {
  it("says only as much of the date as is known", () => {
    expect(visitDateLabel(visit("a", 2022, 10, 14))).toBe("October 14, 2022");
    expect(visitDateLabel(visit("a", 2019, 4))).toBe("April 2019");
    expect(visitDateLabel(visit("a", 2017))).toBe("2017");
  });

  it("counts and sums up", () => {
    expect([visitCount(1), visitCount(3)]).toEqual(["1 visit", "3 visits"]);
    expect(visitSummary([visit("a", 2019), visit("b", 2014, 6), visit("c", 2022)])).toBe("3 visits, first in 2014");
    expect(visitSummary([visit("a", 2021)])).toBe("1 visit, in 2021");
    expect(visitSummary([])).toBe("No visits recorded");
  });
});
