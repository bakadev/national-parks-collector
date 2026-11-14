import { describe, expect, test } from "vitest";
import { PARKS } from "@/data/parks";
import type { CollectionData } from "@/lib/collection/types";
import { MILESTONES, milestoneProgress, newlyUnlocked } from "@/lib/milestones";

const MOCK14 = [
  "acadia",
  "shenandoah",
  "great-smoky-mountains",
  "rocky-mountain",
  "death-valley",
  "joshua-tree",
  "kings-canyon",
  "sequoia",
  "yosemite",
  "grand-canyon",
  "canyonlands",
  "arches",
  "bryce-canyon",
  "zion",
];

const dayOf = (i: number) => new Date(Date.UTC(2026, 0, i + 1)).toISOString();

function collectionOf(slugs: string[]): CollectionData {
  const parks: CollectionData["parks"] = {};
  slugs.forEach((slug, i) => {
    parks[slug] = { collectedAt: dayOf(i) };
  });
  return { version: 1, parks };
}

const mock14 = collectionOf(MOCK14);
const get = (id: string) => MILESTONES.find((m) => m.id === id)!;

describe("milestoneProgress", () => {
  test("MOCK14 set rule m5 is 4 of 5 with capitol-reef remaining", () => {
    expect(milestoneProgress(get("m5"), mock14)).toEqual({
      got: 4,
      of: 5,
      unlocked: false,
      remaining: ["capitol-reef"],
      unlockedAt: null,
    });
  });

  test("MOCK14 ten is unlocked at the 10th collected date", () => {
    const p = milestoneProgress(get("ten"), mock14);
    expect(p.unlocked).toBe(true);
    expect(p.got).toBe(10);
    expect(p.of).toBe(10);
    expect(p.remaining).toEqual([]);
    expect(p.unlockedAt).toBe(dayOf(9));
  });

  test("MOCK14 q is 14 of 25 and locked", () => {
    const p = milestoneProgress(get("q"), mock14);
    expect(p.got).toBe(14);
    expect(p.of).toBe(25);
    expect(p.unlocked).toBe(false);
    expect(p.unlockedAt).toBeNull();
  });

  test("set rule unlockedAt is the latest collectedAt in the set", () => {
    const data = collectionOf(["zion", "arches", "canyonlands", "bryce-canyon", "capitol-reef"]);
    const p = milestoneProgress(get("m5"), data);
    expect(p.unlocked).toBe(true);
    expect(p.unlockedAt).toBe(dayOf(4));
  });
});

describe("newlyUnlocked", () => {
  test("adding capitol-reef unlocks m5", () => {
    const after = collectionOf([...MOCK14, "capitol-reef"]);
    expect(newlyUnlocked(mock14, after).map((m) => m.id)).toEqual(["m5"]);
  });

  test("removing zion from an unlocked m5 returns nothing", () => {
    const before = collectionOf([...MOCK14, "capitol-reef"]);
    const after = collectionOf(MOCK14.filter((s) => s !== "zion").concat("capitol-reef"));
    expect(newlyUnlocked(before, after)).toEqual([]);
  });

  test("re-collecting zion returns m5 again", () => {
    const withoutZion = collectionOf(MOCK14.filter((s) => s !== "zion").concat("capitol-reef"));
    const withZion = collectionOf([...MOCK14, "capitol-reef"]);
    expect(newlyUnlocked(withoutZion, withZion).map((m) => m.id)).toEqual(["m5"]);
  });

  test("collecting the 10th park returns ten", () => {
    const nine = collectionOf(MOCK14.slice(0, 9));
    const ten = collectionOf(MOCK14.slice(0, 10));
    expect(newlyUnlocked(nine, ten).map((m) => m.id)).toEqual(["ten"]);
  });

  test("collecting an 11th park returns nothing", () => {
    const ten = collectionOf(MOCK14.slice(0, 10));
    const eleven = collectionOf(MOCK14.slice(0, 11));
    expect(newlyUnlocked(ten, eleven)).toEqual([]);
  });
});

describe("MILESTONES definitions", () => {
  test("b48 has 12 slugs and every milestone slug exists in PARKS", () => {
    const b48 = get("b48").rule;
    expect(b48.kind === "set" && b48.slugs).toHaveLength(12);
    const known = new Set(PARKS.map((p) => p.slug));
    for (const m of MILESTONES) {
      if (m.rule.kind === "set") {
        for (const slug of m.rule.slugs) expect(known.has(slug), `${m.id}: ${slug}`).toBe(true);
      }
    }
  });

  test("ak lists exactly the alaska-region parks", () => {
    const rule = get("ak").rule;
    const alaska = PARKS.filter((p) => p.region === "alaska").map((p) => p.slug);
    expect(rule.kind === "set" && [...rule.slugs].sort()).toEqual([...alaska].sort());
  });
});
