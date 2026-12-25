import { describe, expect, it } from "vitest";
import { sharedVisits } from "./shared-visits";
import type { Visit } from "./visits";

const visit = (id: string, date: [number, number?, number?], note = "", isPublic = false): Visit => ({
  id,
  year: date[0],
  month: date[1] ?? null,
  day: date[2] ?? null,
  note,
  public: isPublic,
});

const VISITS = {
  zion: [visit("z1", [2022, 10, 14], "Gold", true), visit("z2", [2019, 4], "PRIVATE-7Q"), visit("z3", [2014, 6, 21])],
  yosemite: [visit("y1", [2017])],
  acadia: [visit("a1", [2021, 9, 3], "Sunrise", true)],
};

describe("sharedVisits", () => {
  it("gives counts, the first year, and public notes with their month, A–Z by park", () => {
    expect(sharedVisits(VISITS, true)).toEqual([
      { slug: "acadia", summary: "1 visit, in 2021", notes: [{ text: "Sunrise", date: "September 2021" }] },
      { slug: "yosemite", summary: "1 visit, in 2017", notes: [] },
      { slug: "zion", summary: "3 visits, first in 2014", notes: [{ text: "Gold", date: "October 2022" }] },
    ]);
  });

  it("gives only public notes, without dates, while counts and dates are off", () => {
    expect(sharedVisits(VISITS, false)).toEqual([
      { slug: "acadia", summary: null, notes: [{ text: "Sunrise", date: null }] },
      { slug: "zion", summary: null, notes: [{ text: "Gold", date: null }] },
    ]);
  });

  it("gives nothing for no visits, an empty note, or a park we don't know", () => {
    expect(sharedVisits({ zion: [] }, true)).toEqual([]);
    expect(sharedVisits({ zion: [visit("z", [2020], "", true)] }, false)).toEqual([]);
    expect(sharedVisits({ narnia: [visit("n", [2020], "Snow", true)] }, true)).toEqual([]);
  });

  it("puts the newest note first, and dates one with only its year", () => {
    const zion = [visit("a", [2014], "Old", true), visit("b", [2022, 1, 2], "New", true)];
    expect(sharedVisits({ zion }, true)[0].notes).toEqual([{ text: "New", date: "January 2022" }, { text: "Old", date: "2014" }]);
  });
});
