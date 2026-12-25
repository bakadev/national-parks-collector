import { describe, expect, it } from "vitest";
import { collectionCsv } from "./export";

/** Midday on that day where the test runs, so the file's local date is certain. */
const on = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).toISOString();

describe("collectionCsv", () => {
  it("lists collected parks oldest first, then the wishlist, with the person's own dates", () => {
    const csv = collectionCsv({
      version: 1,
      parks: { zion: { collectedAt: on(2024, 5, 9) }, yellowstone: { collectedAt: on(2023, 12, 1) } },
      wishlist: { "american-samoa": { addedAt: on(2025, 1, 2) } },
    });
    expect(csv).toBe(
      "\uFEFF" +
        [
          "Park,State,List,Date added",
          "Yellowstone National Park,ID MT WY,Collected,2023-12-01",
          "Zion National Park,UT,Collected,2024-05-09",
          "National Park of American Samoa,AS,Want to go,2025-01-02",
          "",
        ].join("\r\n"),
    );
  });

  it("skips parks it doesn't know and keeps accents readable", () => {
    const csv = collectionCsv({ version: 1, parks: { nowhere: { collectedAt: on(2024, 1, 1) }, haleakala: { collectedAt: on(2024, 1, 1) } } });
    expect(csv.split("\r\n")).toHaveLength(3);
    expect(csv).toContain("Haleakal");
  });
});

describe("visits in the file", () => {
  const visit = (year: number, month: number | null, day: number | null, note = "") => ({ id: `${year}`, year, month, day, note, public: false });
  const zion = { version: 1 as const, parks: { zion: { collectedAt: on(2024, 5, 9) } } };
  const lines = (note: string) => collectionCsv(zion, { zion: [visit(2022, 10, 14, note)] }).split("Park,Visit date,Note\r\n")[1];

  it("lists them below the parks, with as much of the date as is known", () => {
    const csv = collectionCsv(zion, { zion: [visit(2022, 10, 4), visit(2019, 4, null), visit(2014, null, null)] });
    expect(csv.split("\r\n").slice(2)).toEqual([
      "",
      "Park,Visit date,Note",
      "Zion National Park,2022-10-04,",
      "Zion National Park,2019-04,",
      "Zion National Park,2014,",
      "",
    ]);
  });

  it("leaves the section out when there are none", () => {
    expect(collectionCsv(zion, {})).not.toContain("Visit date");
  });

  it("keeps a note whole, whatever is in it", () => {
    expect(lines('Rain, "again"\nand mud')).toBe('Zion National Park,2022-10-14,"Rain, ""again""\nand mud"\r\n');
  });

  it.each(["=1+1", "+1", "-1", "@A1", "\t=1"])("stops a spreadsheet running %j as a formula", (note) => {
    expect(lines(note)).toBe(`Zion National Park,2022-10-14,"'${note}"\r\n`);
  });
});
