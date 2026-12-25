import { describe, expect, it } from "vitest";
import { shareOptions } from "./share-options";

const data = (dates: Record<string, string>) => ({
  version: 1 as const,
  parks: Object.fromEntries(Object.entries(dates).map(([slug, d]) => [slug, { collectedAt: `${d}T00:00:00.000Z` }])),
});

describe("shareOptions", () => {
  it("lists what has been collected, earned and completed, newest first", () => {
    const options = shareOptions(
      data({
        acadia: "2024-01-01",
        zion: "2020-01-01",
        arches: "2020-01-02",
        "bryce-canyon": "2020-01-03",
        canyonlands: "2020-01-04",
        "capitol-reef": "2025-01-01",
      }),
    );
    expect(options.parks).toEqual(["capitol-reef", "acadia", "canyonlands", "bryce-canyon", "arches", "zion"]);
    // Utah was finished by Capitol Reef, after Acadia finished Maine.
    expect(options.states).toEqual(["UT", "ME"]);
    expect(options.badges[0]).toBe("m5");
    expect(options.badges).toContain("first");
    expect(options.badges.at(-1)).toBe("first");
  });

  it("has nothing for an empty collection", () => {
    expect(shareOptions(data({}))).toEqual({ parks: [], badges: [], states: [] });
  });
});
