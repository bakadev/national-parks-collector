import { describe, expect, it } from "vitest";
import { badgePoint, distanceToRings, insideRings, parsePathRings, ringsBBox } from "@/lib/geometry";

// A 100×100 square with a 40×40 hole, and a far-away 10×10 island.
const D = "M0,0L100,0L100,100L0,100Z" + "M30,30L70,30L70,70L30,70Z" + "M200,0L210,0L210,10L200,10Z";

describe("path geometry", () => {
  it("parses d3 path data (M/L/Z, one decimal) into rings", () => {
    const rings = parsePathRings("M1.5,2L3,4.5L-1,0Z" + "M10,10L12,10L12,12Z");
    expect(rings).toEqual([
      [[1.5, 2], [3, 4.5], [-1, 0]],
      [[10, 10], [12, 10], [12, 12]],
    ]);
  });

  it("measures the bounding box as [x, y, w, h]", () => {
    expect(ringsBBox(parsePathRings(D))).toEqual([0, 0, 210, 100]);
  });

  it("tests insideness with the even-odd rule (holes are outside)", () => {
    const rings = parsePathRings(D);
    expect(insideRings(rings, 10, 10)).toBe(true);
    expect(insideRings(rings, 50, 50)).toBe(false);
    expect(insideRings(rings, 205, 5)).toBe(true);
    expect(insideRings(rings, 150, 50)).toBe(false);
  });

  it("measures the distance to the nearest edge", () => {
    const rings = parsePathRings(D);
    expect(distanceToRings(rings, 10, 50)).toBeCloseTo(10);
    expect(distanceToRings(rings, 15, 15)).toBeCloseTo(15);
  });

  it("puts the badge fully inside the shape, near the middle, and clear of the points to avoid", () => {
    const rings = parsePathRings("M0,0L200,0L200,60L0,60Z");
    const point = badgePoint(rings, [], { clearance: 10, fit: 9 });
    expect(point).not.toBeNull();
    const [x, y] = point!;
    expect(insideRings(rings, x, y)).toBe(true);
    expect(distanceToRings(rings, x, y)).toBeGreaterThanOrEqual(12);
    expect(Math.abs(x - 100)).toBeLessThanOrEqual(2);

    const pin = { x: 100, y: 30 };
    const [px, py] = badgePoint(rings, [pin], { clearance: 20, fit: 9 })!;
    expect(Math.hypot(px - pin.x, py - pin.y)).toBeGreaterThanOrEqual(20);
    expect(distanceToRings(rings, px, py)).toBeGreaterThanOrEqual(9);
  });

  it("skips islands too small for the badge and uses one that fits", () => {
    // A 10×10 islet far from the pin, and a 60×60 island holding the pin in one corner.
    const rings = parsePathRings("M0,0L10,0L10,10L0,10Z" + "M100,0L160,0L160,60L100,60Z");
    const [x, y] = badgePoint(rings, [{ x: 110, y: 10 }], { clearance: 20, fit: 9 })!;
    expect(x).toBeGreaterThan(100);
    expect(distanceToRings(rings, x, y)).toBeGreaterThanOrEqual(9);
    expect(Math.hypot(x - 110, y - 10)).toBeGreaterThanOrEqual(20);
  });

  it("returns null when no point both fits and keeps clear of the pins", () => {
    expect(badgePoint(parsePathRings("M0,0L10,0L10,10L0,10Z"), [], { clearance: 10, fit: 9 })).toBeNull();
    const square = parsePathRings("M0,0L30,0L30,30L0,30Z");
    expect(badgePoint(square, [{ x: 15, y: 15 }], { clearance: 20, fit: 9 })).toBeNull();
  });

  it("is deterministic", () => {
    const rings = parsePathRings(D);
    expect(badgePoint(rings, [{ x: 20, y: 20 }], { clearance: 15, fit: 5 })).toEqual(
      badgePoint(rings, [{ x: 20, y: 20 }], { clearance: 15, fit: 5 }),
    );
  });
});
