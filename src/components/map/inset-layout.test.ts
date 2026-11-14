import { describe, expect, it } from "vitest";
import { INSET_ORDER, insetRect, lower48Px } from "@/components/map/inset-layout";
import { MAP } from "@/lib/map";

// ≥lg map widths: a 1024px viewport (976px map) up to the 1320px page max (1272px map), and a bit beyond.
const WIDTHS = Array.from({ length: 19 }, (_, i) => 940 + i * 20);
const HIT = 22; // half the 44px pin button

const lowerPins = Object.entries(MAP.pins).filter(([, p]) => p.region === "lower48");
const landPoints = MAP.regions.lower48.states.flatMap((s) => {
  const n = (s.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const pts: [number, number][] = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
  return pts;
});

const inside = (p: { x: number; y: number }, r: ReturnType<typeof insetRect>, margin: number) =>
  p.x > r.left - margin && p.x < r.right + margin && p.y > r.top - margin && p.y < r.bottom + margin;

describe("≥lg inset layout", () => {
  it("keeps every lower-48 pin's hit area clear of the insets", () => {
    const hits: string[] = [];
    for (const w of WIDTHS)
      for (const id of INSET_ORDER)
        for (const [slug, pin] of lowerPins)
          if (inside(lower48Px(pin.x, pin.y, w), insetRect(id, w), HIT)) hits.push(`${slug} under ${id} at ${w}px`);
    expect(hits).toEqual([]);
  });

  it("keeps the insets off the lower-48 land", () => {
    const hits = new Set<string>();
    for (const w of WIDTHS)
      for (const id of INSET_ORDER)
        if (landPoints.some(([x, y]) => inside(lower48Px(x, y, w), insetRect(id, w), 4))) hits.add(`${id} at ${w}px`);
    expect([...hits]).toEqual([]);
  });
});
