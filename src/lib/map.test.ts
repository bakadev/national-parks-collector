import { describe, expect, it } from "vitest";
import { PARKS } from "@/data/parks";
import { distanceToRings, insideRings, parsePathRings } from "@/lib/geometry";
import { MAP, badgeRadius, pinRegion, type MapRegionId } from "@/lib/map";
import { PIN_DOT_R } from "@/lib/map-badge";

/**
 * FIPS codes of states with no room for a badge clear of the pins: CT, DE, DC, MD, MA, NJ, RI
 * (no parks), and Hawaiʻi, American Samoa and the Virgin Islands, whose islands are too small
 * once the pins are avoided (the Big Island would need a badge under 2/3 size).
 */
const NO_BADGE = ["09", "10", "11", "15", "24", "25", "34", "44", "60", "78"];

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

  it("gives every state a bounding box inside its region", () => {
    for (const id of regionIds) {
      const [w, h] = MAP.regions[id].viewBox;
      for (const s of MAP.regions[id].states) {
        const [x, y, bw, bh] = s.bbox;
        expect(bw, s.fips).toBeGreaterThan(0);
        expect(bh, s.fips).toBeGreaterThan(0);
        expect(x, s.fips).toBeGreaterThanOrEqual(0);
        expect(y, s.fips).toBeGreaterThanOrEqual(0);
        expect(x + bw, s.fips).toBeLessThanOrEqual(w + 0.1);
        expect(y + bh, s.fips).toBeLessThanOrEqual(h + 0.1);
      }
    }
  });

  it("puts every badge fully inside its state and clear of every pin dot and leader anchor", () => {
    for (const id of regionIds) {
      const pins = Object.values(MAP.pins).filter((p) => p.region === id);
      for (const s of MAP.regions[id].states) {
        if (!s.badge) continue;
        const [bx, by] = s.badge;
        const rings = parsePathRings(s.d);
        expect(insideRings(rings, bx, by), `${s.fips} badge inside`).toBe(true);
        expect(distanceToRings(rings, bx, by), `${s.fips} badge fits`).toBeGreaterThanOrEqual(badgeRadius(id));
        for (const p of pins) {
          for (const [px, py] of [[p.x, p.y], [p.ax, p.ay]]) {
            expect(Math.hypot(px - bx, py - by), `${s.fips} badge vs pin`).toBeGreaterThanOrEqual(
              badgeRadius(id) + PIN_DOT_R[id],
            );
          }
        }
      }
    }
  });

  it("omits the badge only where it can't fit (snapshot)", () => {
    const none = regionIds.flatMap((id) => MAP.regions[id].states.filter((s) => !s.badge).map((s) => s.fips));
    expect(none.sort()).toEqual(NO_BADGE);
  });

  it("applies pinOffset to the true projected point", () => {
    for (const park of PARKS) {
      const p = MAP.pins[park.slug];
      expect(p.x).toBeCloseTo(p.ax + (park.pinOffset?.dx ?? 0), 1);
      expect(p.y).toBeCloseTo(p.ay + (park.pinOffset?.dy ?? 0), 1);
    }
  });
});
