import { describe, expect, it } from "vitest";
import { PARKS } from "@/data/parks";
import { MAP, pinRegion, type MapRegionId } from "@/lib/map";

const regionIds = Object.keys(MAP.regions) as MapRegionId[];

describe("map geometry", () => {
  it("has one pin per park", () => {
    expect(Object.keys(MAP.pins)).toHaveLength(63);
    expect(PARKS).toHaveLength(63);
  });

  it("draws at least one state in every region", () => {
    for (const id of regionIds) expect(MAP.regions[id].states.length).toBeGreaterThanOrEqual(1);
  });

  it("includes American Samoa and the U.S. Virgin Islands", () => {
    expect(MAP.regions.as.states.some((s) => s.fips === "60")).toBe(true);
    expect(MAP.regions.vi.states.some((s) => s.fips === "78")).toBe(true);
  });

  it("puts every pin inside its region viewBox", () => {
    for (const [slug, p] of Object.entries(MAP.pins)) {
      const [w, h] = MAP.regions[p.region].viewBox;
      expect(p.x, `${slug} x`).toBeGreaterThanOrEqual(0);
      expect(p.x, `${slug} x`).toBeLessThanOrEqual(w);
      expect(p.y, `${slug} y`).toBeGreaterThanOrEqual(0);
      expect(p.y, `${slug} y`).toBeLessThanOrEqual(h);
    }
  });

  it("keeps pins in a region at least 16 units apart", () => {
    const tooClose: string[] = [];
    for (const id of regionIds) {
      const pins = Object.entries(MAP.pins).filter(([, p]) => p.region === id);
      for (let i = 0; i < pins.length; i++) {
        for (let j = i + 1; j < pins.length; j++) {
          const [a, pa] = pins[i];
          const [b, pb] = pins[j];
          const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
          if (d < 16) tooClose.push(`${a} / ${b}: ${d.toFixed(1)}`);
        }
      }
    }
    expect(tooClose).toEqual([]);
  });

  it("keeps leader lines at most 40 units long", () => {
    for (const [slug, p] of Object.entries(MAP.pins)) {
      expect(Math.hypot(p.x - p.ax, p.y - p.ay), slug).toBeLessThanOrEqual(40);
    }
  });

  it("agrees with pinRegion for every park", () => {
    for (const park of PARKS) expect(MAP.pins[park.slug].region, park.slug).toBe(pinRegion(park));
  });

  it("applies pinOffset to the true projected point", () => {
    for (const park of PARKS) {
      const p = MAP.pins[park.slug];
      expect(p.x).toBeCloseTo(p.ax + (park.pinOffset?.dx ?? 0), 1);
      expect(p.y).toBeCloseTo(p.ay + (park.pinOffset?.dy ?? 0), 1);
    }
  });
});
