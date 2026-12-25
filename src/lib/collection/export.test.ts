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
