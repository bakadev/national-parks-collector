// Planar helpers for the generated map's SVG paths (d3 output: M/L/Z, one decimal).
// Used by scripts/build-map.ts at build time; nothing here ships a geometry library.

export type Ring = [number, number][];
export type BBox = [x: number, y: number, w: number, h: number];

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Splits SVG path data made of M, L and Z commands into closed rings. */
export function parsePathRings(d: string): Ring[] {
  const rings: Ring[] = [];
  let ring: Ring | null = null;
  for (const [, cmd, args] of d.matchAll(/([MLZ])([^MLZ]*)/gi)) {
    const nums = args.trim() ? args.trim().split(/[\s,]+/).map(Number) : [];
    if (cmd.toUpperCase() === "M") {
      ring = [];
      rings.push(ring);
    }
    if (cmd.toUpperCase() === "Z") {
      ring = null;
      continue;
    }
    for (let i = 0; i + 1 < nums.length; i += 2) ring?.push([nums[i], nums[i + 1]]);
  }
  return rings.filter((r) => r.length > 0);
}

/** The rings' bounding box, rounded to one decimal. */
export function ringsBBox(rings: Ring[]): BBox {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const ring of rings) {
    for (const [x, y] of ring) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return [r1(x0), r1(y0), r1(x1 - x0), r1(y1 - y0)];
}

/** Even-odd point-in-polygon, so holes (lakes, enclaves) count as outside. */
export function insideRings(rings: Ring[], x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** Distance from (x, y) to the nearest edge of any ring. */
export function distanceToRings(rings: Ring[], x: number, y: number): number {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j];
      const [bx, by] = ring[i];
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
      best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
    }
  }
  return best;
}

/**
 * Where a state's completion badge goes, or null if it can't go anywhere. Hard constraints:
 * the badge (radius `fit`) lies wholly inside the shape, and its centre keeps `clearance` from
 * every point in `avoid` (pin dots, leader anchors). Among the grid points that pass, it
 * prefers ones at least `depth` from the edges, then the one nearest the bounding-box centre.
 * Deterministic: the same input gives the same point.
 */
export function badgePoint(
  rings: Ring[],
  avoid: { x: number; y: number }[],
  { clearance, fit, depth = 12 }: { clearance: number; fit: number; depth?: number },
): [number, number] | null {
  const [bx, by, bw, bh] = ringsBBox(rings);
  const cx = bx + bw / 2;
  const cy = by + bh / 2;
  // A little over each limit, so rounding the result to one decimal can't bring it under.
  const clear = clearance + 0.1;
  const room = fit + 0.1;
  const step = Math.min(2, Math.max(0.25, Math.min(bw, bh) / 60));
  let best: { x: number; y: number; score: number } | null = null;
  for (let y = by + step / 2; y < by + bh; y += step) {
    for (let x = bx + step / 2; x < bx + bw; x += step) {
      if (!insideRings(rings, x, y)) continue;
      if (avoid.some((p) => Math.hypot(p.x - x, p.y - y) < clear)) continue;
      const edge = distanceToRings(rings, x, y);
      if (edge < room) continue;
      const score = Math.min(edge, Math.max(depth, room)) - 0.01 * Math.hypot(x - cx, y - cy);
      if (!best || score > best.score) best = { x, y, score };
    }
  }
  return best ? [r1(best.x), r1(best.y)] : null;
}
