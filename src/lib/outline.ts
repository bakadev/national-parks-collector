// Turns a park boundary (GeoJSON lon/lat rings) into a small SVG silhouette. Used by
// scripts/build-outlines.ts; the output lands in src/data/park-outlines.generated.json.
//
// The projection is planar on purpose: x = lon·cos(lat0), y = −lat, with lat0 the mean latitude.
// Parks are small enough that this looks right, and it sidesteps d3's spherical winding rules,
// which turn wrongly wound NPS rings into "the whole globe minus the park".

type Pt = [number, number];

/** Rings whose bounding box is under this many px on both sides are dropped (tiny islets). */
const MIN_RING_PX = 1.5;

const r1 = (n: number) => {
  const v = Math.round(n * 10) / 10;
  return v === 0 ? 0 : v;
};

function segmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Douglas–Peucker. Always keeps the first and last points. */
export function simplifyRing(points: Pt[], tolerance: number): Pt[] {
  if (points.length <= 2) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    let maxDist = 0;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const d = segmentDistance(points[i], points[first], points[last]);
      if (d > maxDist) {
        maxDist = d;
        index = i;
      }
    }
    if (index !== -1 && maxDist > tolerance) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

type Box = { x0: number; y0: number; x1: number; y1: number };

function bounds(rings: Pt[][]): Box {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const ring of rings)
    for (const [x, y] of ring) {
      b.x0 = Math.min(b.x0, x);
      b.y0 = Math.min(b.y0, y);
      b.x1 = Math.max(b.x1, x);
      b.y1 = Math.max(b.y1, y);
    }
  return b;
}

/** Fits rings into box×box, keeping the aspect ratio, anchored at the top left. */
function fit(rings: Pt[][], box: number): { rings: Pt[][]; w: number; h: number } {
  const b = bounds(rings);
  const span = Math.max(b.x1 - b.x0, b.y1 - b.y0);
  const k = span > 0 ? box / span : 1;
  return {
    rings: rings.map((ring) => ring.map(([x, y]) => [(x - b.x0) * k, (y - b.y0) * k] as Pt)),
    w: (b.x1 - b.x0) * k,
    h: (b.y1 - b.y0) * k,
  };
}

/**
 * Like `outlinePath`, plus the drawing's width and height (the longer side equals `box`).
 * `polygons` is GeoJSON-shaped: polygon → rings → [lon, lat]. Only each polygon's outer ring is drawn.
 */
export function outlineShape(
  polygons: Pt[][][],
  box: number,
  tolerance: number,
): { d: string; w: number; h: number } | null {
  const outers = polygons.map((poly) => poly[0] ?? []).filter((ring) => ring.length >= 3);
  if (outers.length === 0) return null;

  let latSum = 0;
  let count = 0;
  for (const ring of outers)
    for (const [, lat] of ring) {
      latSum += lat;
      count++;
    }
  const cos = Math.cos(((latSum / count) * Math.PI) / 180);
  const projected = outers.map((ring) => ring.map(([lon, lat]) => [lon * cos, -lat] as Pt));

  // Drop islets too small to see, then refit so the kept rings fill the box.
  const first = fit(projected, box);
  const big = projected.filter((_, i) => {
    const b = bounds([first.rings[i]]);
    return b.x1 - b.x0 >= MIN_RING_PX || b.y1 - b.y0 >= MIN_RING_PX;
  });
  const fitted = fit(big.length ? big : projected, box);

  const parts: string[] = [];
  for (const ring of fitted.rings) {
    const open = ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1] ? ring : [...ring, ring[0]];
    const simple = simplifyRing(open, tolerance).slice(0, -1);
    const pts: Pt[] = [];
    for (const [x, y] of simple) {
      const p: Pt = [r1(x), r1(y)];
      const prev = pts.at(-1);
      if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) pts.push(p);
    }
    if (pts.length < 3) continue;
    parts.push(`M${pts.map(([x, y]) => `${x} ${y}`).join("L")}Z`);
  }
  if (parts.length === 0) return null;
  return { d: parts.join(""), w: r1(fitted.w), h: r1(fitted.h) };
}

/** Lon/lat rings → an SVG path ("M…Z" per polygon) fitted to a box×box square, or null if empty. */
export function outlinePath(polygons: Pt[][][], box: number, tolerance: number): string | null {
  return outlineShape(polygons, box, tolerance)?.d ?? null;
}
