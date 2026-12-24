// Shield geometry from design/canvas/Main.dc.html (Art kit), in % of the patch box.
// Used by src/components/patch.tsx and scripts/build-share-art.tsx.

type Point = readonly [number, number];

/** The white edge. */
export const PATCH_OUTER: readonly Point[] = [[50, 1.25], [97.5, 12.9], [97.5, 87.1], [50, 98.75], [2.5, 87.1], [2.5, 12.9]];
/** The art inside it. */
export const PATCH_INNER: readonly Point[] = [[50, 4.17], [94, 15], [94, 85], [50, 95.8], [6, 85], [6, 15]];

export const cssPolygon = (points: readonly Point[]) => `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(", ")})`;

export const svgPoints = (points: readonly Point[], width: number, height: number) =>
  points.map(([x, y]) => `${(x * width) / 100},${(y * height) / 100}`).join(" ");
