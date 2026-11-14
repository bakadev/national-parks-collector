import { describe, expect, test } from "vitest";
import { PARKS } from "@/data/parks";
import { emWidth, letterName, nameMaxWidth, PATCH_SIZES, type PatchSize } from "@/lib/patch-lettering";

const SIZES = Object.keys(PATCH_SIZES) as PatchSize[];
const XL = PATCH_SIZES.xl.w;

describe("letterName", () => {
  test("a short name sets one line on the board's 74% band", () => {
    const l = letterName("Zion", XL);
    expect(l.lines).toEqual(["ZION"]);
    expect(l.bandTop).toBe("74%");
    expect(l.fontSize).toBe(19);
  });

  test.each([
    ["Black Canyon of the Gunnison", ["BLACK CANYON", "OF THE GUNNISON"]],
    ["Great Smoky Mountains", ["GREAT SMOKY", "MOUNTAINS"]],
    ["Wrangell–St. Elias", ["WRANGELL–", "ST. ELIAS"]],
    ["Gates of the Arctic", ["GATES OF", "THE ARCTIC"]],
  ])("%s breaks onto two balanced lines on the 68% band", (name, expected) => {
    for (const size of SIZES) {
      const l = letterName(name, PATCH_SIZES[size].w);
      expect(l.bandTop).toBe("68%");
      expect(l.lines).toEqual(expected);
    }
    // Rejoining at the break gives back the name: the break is at a space or after a dash.
    const [a, b] = expected;
    expect([`${a} ${b}`, `${a}${b}`]).toContain(name.toUpperCase());
    expect(a.endsWith("–") || name.toUpperCase() === `${a} ${b}`).toBe(true);
  });

  test("every park name fits the band width at every size", () => {
    for (const park of PARKS) {
      for (const size of SIZES) {
        const w = PATCH_SIZES[size].w;
        const l = letterName(park.name, w);
        expect(l.lines.length).toBeLessThanOrEqual(2);
        for (const line of l.lines) {
          expect(l.fontSize * emWidth(line, l.tracking), `${park.name} @ ${size}: ${line}`).toBeLessThanOrEqual(
            nameMaxWidth(w) + 1e-9,
          );
        }
      }
    }
  });
});
