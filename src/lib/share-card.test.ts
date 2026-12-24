import { describe, expect, it } from "vitest";
import {
  CARD_SIZES,
  cardWords,
  earnedFeature,
  featureParam,
  parseFeature,
  parseStyle,
  shareEnding,
} from "@/lib/share-card";

const UTAH = ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"];

describe("features and styles", () => {
  it("reads a feature, telling the ak badge from the AK state", () => {
    expect(parseFeature("park-zion")).toEqual({ kind: "park", slug: "zion" });
    expect(parseFeature("badge-ak")).toEqual({ kind: "badge", id: "ak" });
    expect(parseFeature("state-ak")).toEqual({ kind: "state", code: "AK" });
  });

  it("falls back to everything for anything it doesn't know", () => {
    for (const bad of [null, undefined, "", "zion", "park-narnia", "badge-x", "state-zz", "park-", "PARK-zion", "state-UT"]) {
      expect(parseFeature(bad)).toEqual({ kind: "all" });
    }
  });

  it("reads a style, falling back to the first", () => {
    expect(parseStyle("map")).toBe("map");
    expect(parseStyle("green")).toBe("green");
    for (const other of [null, undefined, "", "art", "neon"]) expect(parseStyle(other)).toBe("art");
  });

  it("round-trips", () => {
    for (const f of ["park-black-canyon-of-the-gunnison", "badge-m5", "state-ut"]) {
      expect(featureParam(parseFeature(f))).toBe(f);
    }
    expect(featureParam({ kind: "all" })).toBeNull();
  });

  it("keeps only what these parks have earned", () => {
    expect(earnedFeature({ kind: "park", slug: "zion" }, UTAH)).toEqual({ kind: "park", slug: "zion" });
    expect(earnedFeature({ kind: "park", slug: "zion" }, ["arches"])).toEqual({ kind: "all" });
    expect(earnedFeature({ kind: "state", code: "UT" }, UTAH)).toEqual({ kind: "state", code: "UT" });
    expect(earnedFeature({ kind: "state", code: "UT" }, UTAH.slice(1))).toEqual({ kind: "all" });
    expect(earnedFeature({ kind: "badge", id: "m5" }, UTAH)).toEqual({ kind: "badge", id: "m5" });
    expect(earnedFeature({ kind: "badge", id: "m5" }, UTAH.slice(1))).toEqual({ kind: "all" });
  });

  it("builds the link's ending", () => {
    expect(shareEnding({ kind: "all" }, "art")).toBe("");
    expect(shareEnding({ kind: "all" }, "map")).toBe("?s=map");
    expect(shareEnding({ kind: "park", slug: "zion" }, "art")).toBe("?f=park-zion");
    expect(shareEnding({ kind: "state", code: "UT" }, "green")).toBe("?f=state-ut&s=green");
  });

  it("has the three sizes", () => {
    expect(CARD_SIZES).toEqual({
      card: { width: 1200, height: 630 },
      square: { width: 1080, height: 1080 },
      tall: { width: 1080, height: 1920 },
    });
  });
});

describe("card words", () => {
  const title = (f: string | null, name: string | null) => cardWords(parseFeature(f), name, UTAH).title;

  it("says what was shared and by whom", () => {
    expect(cardWords(parseFeature("park-zion"), "Sam", UTAH)).toEqual({
      title: "Zion, collected by Sam",
      description: "5 of 63 national parks",
    });
    expect(title("badge-m5", "Sam")).toBe("Mighty 5, earned by Sam");
    expect(title("state-ut", "Sam")).toBe("Utah complete, by Sam");
    expect(title(null, "Sam")).toBe("Sam’s collection");
  });

  it("drops the name when there is none", () => {
    expect(title("park-zion", null)).toBe("Zion, collected");
    expect(title("badge-m5", null)).toBe("Mighty 5, earned");
    expect(title("state-ut", null)).toBe("Utah complete");
    expect(title(null, null)).toBe("A national parks collection");
  });
});
