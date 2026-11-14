// Pure lettering for the patch name band (used by src/components/patch.tsx).

export type PatchSize = "sm" | "md" | "lg" | "xl";

/** Patch boxes in px. xl is the Art kit board's reference size. */
export const PATCH_SIZES: Record<PatchSize, { w: number; h: number }> = {
  sm: { w: 64, h: 77 },
  md: { w: 100, h: 120 },
  lg: { w: 128, h: 154 },
  xl: { w: 190, h: 228 },
};

/** Board reference width: the Art kit draws patches at 190px. */
const BOARD_W = 190;

// Advance widths of Oswald 700 capitals, in em (measured with canvas measureText in Chrome).
const ADVANCE: Record<string, number> = {
  A: 0.551, B: 0.588, C: 0.563, D: 0.586, E: 0.447, F: 0.434, G: 0.582, H: 0.61, I: 0.301,
  J: 0.349, K: 0.567, L: 0.443, M: 0.704, N: 0.561, O: 0.586, P: 0.571, Q: 0.586, R: 0.6,
  S: 0.514, T: 0.445, U: 0.588, V: 0.526, W: 0.697, X: 0.515, Y: 0.493, Z: 0.433,
  " ": 0.256, ".": 0.244, "–": 0.558, "-": 0.324, "ʻ": 0.203, "'": 0.17,
};
const DEFAULT_ADVANCE = 0.58;

/** Rendered width of `text` in em, including letter-spacing after every glyph. */
export function emWidth(text: string, tracking: number): number {
  let w = 0;
  for (const ch of text) w += (ADVANCE[ch] ?? DEFAULT_ADVANCE) + tracking;
  return w;
}

/** Width the name is fitted to: 76% of the patch, inside the shield's 88% art width. */
export function nameMaxWidth(patchWidth: number): number {
  return patchWidth * 0.76;
}

export type Lettering = {
  lines: string[];
  fontSize: number;
  /** Letter-spacing in em. */
  tracking: number;
  /** Where the dark band starts, as a CSS percentage of the patch height. */
  bandTop: "74%" | "68%";
};

/**
 * Sets the park name in the band. Short names use the board's single line
 * (19px at xl, 0.14em tracking) on the board's 74% band. A name that would
 * have to shrink below ~70% of that breaks onto two balanced lines at a space
 * or after a dash, on a taller 68% band, so long names like "Black Canyon of
 * the Gunnison" stay large and the sub-line clears the shield point.
 */
export function letterName(name: string, width: number): Lettering {
  const s = width / BOARD_W;
  const maxW = nameMaxWidth(width);
  const upper = name.toUpperCase();

  const one = Math.min(19 * s, maxW / emWidth(upper, 0.14));
  const single: Lettering = { lines: [upper], fontSize: one, tracking: 0.14, bandTop: "74%" };
  if (one >= 13 * s) return single;

  let best: [string, string] | null = null;
  let bestW = Infinity;
  for (let i = 1; i < upper.length; i++) {
    const ch = upper[i - 1];
    let a: string, b: string;
    if (ch === " ") [a, b] = [upper.slice(0, i - 1), upper.slice(i)];
    else if (ch === "–" || ch === "-") [a, b] = [upper.slice(0, i), upper.slice(i)];
    else continue;
    const w = Math.max(emWidth(a, 0.1), emWidth(b, 0.1));
    if (w < bestW) [best, bestW] = [[a, b], w];
  }
  if (!best) return single;
  return { lines: best, fontSize: Math.min(14 * s, maxW / bestW), tracking: 0.1, bandTop: "68%" };
}
