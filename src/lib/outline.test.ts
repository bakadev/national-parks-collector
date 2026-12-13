import { describe, expect, it } from "vitest";
import { outlinePath, simplifyRing } from "@/lib/outline";

const coords = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe("simplifyRing", () => {
  it("reduces a straight 5-point line to its two ends", () => {
    const line: [number, number][] = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]];
    expect(simplifyRing(line, 0.6)).toEqual([[0, 0], [4, 0]]);
  });

  it("keeps the corner of an L shape", () => {
    const l: [number, number][] = [[0, 0], [0, 5], [0, 10], [5, 10], [10, 10]];
    expect(simplifyRing(l, 0.6)).toEqual([[0, 0], [0, 10], [10, 10]]);
  });
});

describe("outlinePath", () => {
  it("fits a unit square to the box", () => {
    const square: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    const d = outlinePath([[square]], 120, 0.6)!;
    expect(d).toMatch(/^M[\d.]+ [\d.]+.*Z$/);
    expect(d.match(/M/g)).toHaveLength(1);
    const nums = coords(d);
    expect(nums.length).toBeGreaterThanOrEqual(8);
    for (const n of nums) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(120);
    }
    expect(Math.min(...nums)).toBe(0);
    expect(Math.max(...nums)).toBe(120);
  });

  it("draws one subpath per polygon of a MultiPolygon", () => {
    const a: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
    const b: [number, number][] = [[3, 0], [4, 0], [4, 1], [3, 1], [3, 0]];
    const d = outlinePath([[a], [b]], 120, 0.6)!;
    expect(d.match(/M/g)).toHaveLength(2);
  });

  it("returns null for empty input", () => {
    expect(outlinePath([], 120, 0.6)).toBeNull();
    expect(outlinePath([[[]]], 120, 0.6)).toBeNull();
  });
});
