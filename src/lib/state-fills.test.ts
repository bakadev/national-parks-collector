import { describe, expect, it } from "vitest";
import type { CollectionData } from "@/lib/collection/types";
import { artPlacement, keepsBadge, smallStatesWithParks, stateFills } from "@/lib/state-fills";

const UTAH = ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"];
const FLORIDA = ["biscayne", "dry-tortugas", "everglades"];
const ALASKA = [
  "denali",
  "gates-of-the-arctic",
  "glacier-bay",
  "katmai",
  "kenai-fjords",
  "kobuk-valley",
  "lake-clark",
  "wrangell-st-elias",
];

/** Collected in the given order, one minute apart (or at the given times). */
function collection(slugs: string[], at?: Record<string, string>): CollectionData {
  const parks: CollectionData["parks"] = {};
  slugs.forEach((slug, i) => {
    parks[slug] = { collectedAt: at?.[slug] ?? new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() };
  });
  return { version: 1, parks };
}

describe("stateFills", () => {
  it("fills Utah with the art of its earliest-collected park", () => {
    expect(stateFills(collection(UTAH)).UT).toEqual({ kind: "art", slug: "arches" });
    const zionFirst = ["zion", ...UTAH.filter((s) => s !== "zion")];
    expect(stateFills(collection(zionFirst)).UT).toEqual({ kind: "art", slug: "zion" });
  });

  it("Yellowstone then Glacier: Montana and Idaho take Yellowstone's art, Wyoming is not complete", () => {
    const fills = stateFills(collection(["yellowstone", "glacier"]));
    expect(fills.MT).toEqual({ kind: "art", slug: "yellowstone" });
    expect(fills.ID).toEqual({ kind: "art", slug: "yellowstone" });
    expect(fills).not.toHaveProperty("WY");
  });

  it("fills Florida with its first-collected park (Biscayne)", () => {
    expect(stateFills(collection(FLORIDA)).FL).toEqual({ kind: "art", slug: "biscayne" });
  });

  it("fills small states with art too (Maine via Acadia)", () => {
    expect(stateFills(collection(["acadia"])).ME).toEqual({ kind: "art", slug: "acadia" });
  });

  it("fills insets with art too (Alaska via its first-collected park, Denali)", () => {
    expect(stateFills(collection(ALASKA)).AK).toEqual({ kind: "art", slug: "denali" });
    expect(stateFills(collection(["american-samoa"])).AS).toEqual({ kind: "art", slug: "american-samoa" });
  });

  it("fills both states of a multi-state park with its art (Great Smoky Mountains)", () => {
    const fills = stateFills(collection(["great-smoky-mountains"]));
    expect(fills.TN).toEqual({ kind: "art", slug: "great-smoky-mountains" });
    expect(fills.NC).toEqual({ kind: "art", slug: "great-smoky-mountains" });
  });

  it("stitches a large state when none of its parks has art", () => {
    const noArt = () => false;
    const fills = stateFills(collection(["great-smoky-mountains", ...UTAH]), noArt);
    expect(fills.TN).toEqual({ kind: "stitched" });
    expect(fills.NC).toEqual({ kind: "stitched" });
    expect(fills.UT).toEqual({ kind: "stitched" });
  });

  it("only lists complete states", () => {
    const fills = stateFills(collection(["zion", "yosemite", "grand-canyon", "rocky-mountain"]));
    expect(fills).toEqual({});
  });

  it("stitches an inset or small state only when none of its parks has art", () => {
    const noArt = () => false;
    expect(stateFills(collection(ALASKA), noArt).AK).toEqual({ kind: "stitched" });
    expect(stateFills(collection(["acadia"]), noArt).ME).toEqual({ kind: "stitched" });
  });

  it("tolerates a park with art but no usable record (it sorts last instead of throwing)", () => {
    const art = (slug: string) => slug === "arches" || slug === "zion";
    // Corrupt entries: a null record, then one with no timestamp. Arches is collected first.
    const nulled = collection(UTAH);
    nulled.parks.arches = null as unknown as CollectionData["parks"][string];
    expect(stateFills(nulled, art).UT).toEqual({ kind: "art", slug: "zion" });
    const untimed = collection(UTAH);
    untimed.parks.arches = {} as CollectionData["parks"][string];
    expect(stateFills(untimed, art).UT).toEqual({ kind: "art", slug: "zion" });
  });

  it("features the earliest-collected park with art; equal times break by slug", () => {
    const art = (slug: string) => slug === "arches" || slug === "zion";
    expect(stateFills(collection(UTAH), art).UT).toEqual({ kind: "art", slug: "arches" });
    expect(stateFills(collection(["zion", ...UTAH.filter((s) => s !== "zion")]), art).UT).toEqual({
      kind: "art",
      slug: "zion",
    });
    const same = Object.fromEntries(UTAH.map((s) => [s, "2026-02-01T00:00:00.000Z"]));
    expect(stateFills(collection(["zion", ...UTAH], same), art).UT).toEqual({ kind: "art", slug: "arches" });
  });
});

describe("small states", () => {
  it("classes Maine-sized lower-48 states and smaller as small (from the projected bbox)", () => {
    // Snapshot: a change to the geometry or the threshold should be a deliberate decision.
    expect(smallStatesWithParks()).toEqual(["IN", "ME", "OH", "SC", "WV"]);
  });
});

describe("keepsBadge", () => {
  it("keeps the star badge on small states and insets, so they still read as complete", () => {
    for (const code of ["IN", "ME", "OH", "SC", "WV", "AK", "HI", "AS", "VI"]) expect(keepsBadge(code)).toBe(true);
  });

  it("drops it on large lower-48 states, where the art itself shows completion", () => {
    for (const code of ["UT", "CA", "TX", "TN"]) expect(keepsBadge(code)).toBe(false);
  });
});

describe("artPlacement", () => {
  const ASPECT = 0.8; // 4:5 portrait

  it("cover-fits a wide state by width, centred by default", () => {
    // 200×100 box: the image is 200 wide, 250 tall, centred vertically.
    expect(artPlacement([10, 20, 200, 100], undefined, ASPECT)).toEqual({ x: 10, y: -55, width: 200, height: 250 });
  });

  it("cover-fits a tall state by height", () => {
    expect(artPlacement([0, 0, 40, 100], undefined, ASPECT)).toEqual({ x: -20, y: 0, width: 80, height: 100 });
  });

  it("puts the focal point at the box centre, without uncovering the box", () => {
    // Focus near the top: the image slides down until its top edge meets the box.
    expect(artPlacement([0, 0, 200, 100], { x: 0.5, y: 0.1 }, ASPECT)).toEqual({ x: 0, y: 0, width: 200, height: 250 });
    // Focus at 30% of the height: 50 - 0.3 × 250 = -25.
    expect(artPlacement([0, 0, 200, 100], { x: 0.5, y: 0.3 }, ASPECT)).toEqual({ x: 0, y: -25, width: 200, height: 250 });
  });

  it("zooms around the focal point", () => {
    const p = artPlacement([0, 0, 200, 100], { x: 0.5, y: 0.5, zoom: 1.5 }, ASPECT);
    expect(p.width).toBe(300);
    expect(p.height).toBe(375);
    expect(p.x + p.width / 2).toBe(100);
    expect(p.y + p.height / 2).toBe(50);
  });
});
