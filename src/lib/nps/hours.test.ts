import { describe, expect, it } from "vitest";
import { formatDateRange, parkToday, summarizeWeek, upcomingExceptions } from "./hours";
import type { NpsHoursException, NpsWeekHours } from "./types";

const week = (o: Partial<NpsWeekHours> = {}, base = "Closed"): NpsWeekHours => ({
  monday: base,
  tuesday: base,
  wednesday: base,
  thursday: base,
  friday: base,
  saturday: base,
  sunday: base,
  ...o,
});

const ex = (name: string, startDate: string, endDate: string): NpsHoursException => ({
  name,
  startDate,
  endDate,
  hours: null,
});

describe("summarizeWeek", () => {
  it("says open 24 hours when every day is All Day", () => {
    expect(summarizeWeek(week({}, "All Day"))).toBe("Open 24 hours");
  });
  it("compares All Day case-insensitively and trimmed", () => {
    expect(summarizeWeek(week({}, " all day "))).toBe("Open 24 hours");
  });
  it("says Closed when every day is Closed", () => {
    expect(summarizeWeek(week())).toBe("Closed");
  });
  it("merges consecutive identical days", () => {
    const w = week(
      { monday: "9:00AM - 5:00PM", tuesday: "9:00AM - 5:00PM", wednesday: "9:00AM - 5:00PM", thursday: "9:00AM - 5:00PM", friday: "9:00AM - 5:00PM" },
      "Closed",
    );
    expect(summarizeWeek(w)).toBe("Mon–Fri 9:00AM - 5:00PM · Sat–Sun Closed");
  });
  it("names a single day alone", () => {
    expect(summarizeWeek(week({ saturday: "7:00AM - Sunset" }, "All Day"))).toBe(
      "Mon–Fri All Day · Sat 7:00AM - Sunset · Sun All Day",
    );
  });
  it("does not say open 24 hours when only some days are All Day", () => {
    expect(summarizeWeek(week({ sunday: "Closed" }, "All Day"))).toBe("Mon–Sat All Day · Sun Closed");
  });
  it("returns null when any day is blank", () => {
    expect(summarizeWeek(week({ wednesday: "  " }, "All Day"))).toBeNull();
  });
  it("returns null for a null week", () => {
    expect(summarizeWeek(null)).toBeNull();
  });
});

describe("upcomingExceptions", () => {
  it("keeps one ending today", () => {
    expect(upcomingExceptions([ex("a", "2026-12-01", "2026-12-13")], "2026-12-13")).toHaveLength(1);
  });
  it("drops one that ended yesterday", () => {
    expect(upcomingExceptions([ex("a", "2026-12-01", "2026-12-12")], "2026-12-13")).toHaveLength(0);
  });
  it("drops unparseable dates", () => {
    expect(upcomingExceptions([ex("a", "bad", "bad"), ex("b", "2026-12-20", "bad")], "2026-12-13")).toHaveLength(0);
  });
  it("caps at three in start order", () => {
    const list = [
      ex("d", "2027-04-01", "2027-04-02"),
      ex("b", "2026-12-20", "2026-12-21"),
      ex("a", "2026-12-14", "2026-12-15"),
      ex("c", "2027-01-01", "2027-01-02"),
    ];
    expect(upcomingExceptions(list, "2026-12-13").map((e) => e.name)).toEqual(["a", "b", "c"]);
  });
});

describe("formatDateRange", () => {
  it("omits the first year when both match", () => {
    expect(formatDateRange("2027-05-22", "2027-09-07")).toBe("May 22 – Sep 7, 2027");
  });
  it("formats a one-day range as a single date", () => {
    expect(formatDateRange("2026-12-24", "2026-12-24")).toBe("Dec 24, 2026");
  });
  it("keeps both years across years", () => {
    expect(formatDateRange("2026-12-20", "2027-01-03")).toBe("Dec 20, 2026 – Jan 3, 2027");
  });
});

describe("parkToday", () => {
  it("is the date in Honolulu, the latest US time zone with parks apart from American Samoa", () => {
    // 05:00 UTC on Dec 14 is still Dec 13 in Hawaii (UTC-10), though Dec 14 everywhere on the mainland.
    expect(parkToday(new Date("2026-12-14T05:00:00Z"))).toBe("2026-12-13");
    expect(parkToday(new Date("2026-12-14T10:00:00Z"))).toBe("2026-12-14");
    expect(parkToday(new Date("2026-01-01T09:59:59Z"))).toBe("2025-12-31");
  });
});
