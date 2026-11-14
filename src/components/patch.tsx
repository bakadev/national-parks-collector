import type { CSSProperties } from "react";
import { patchSrc } from "@/lib/art";
import { cn } from "@/lib/utils";

export type PatchSize = "sm" | "md" | "lg" | "xl";

/** Patch boxes in px. xl is the Art kit board's reference size. */
const SIZES: Record<PatchSize, { w: number; h: number }> = {
  sm: { w: 64, h: 77 },
  md: { w: 100, h: 120 },
  lg: { w: 128, h: 154 },
  xl: { w: 190, h: 228 },
};

// Shield geometry from design/canvas/Main.dc.html (Art kit).
const OUTER = "polygon(50% 1.25%, 97.5% 12.9%, 97.5% 87.1%, 50% 98.75%, 2.5% 87.1%, 2.5% 12.9%)";
const INNER = "polygon(50% 4.17%, 94% 15%, 94% 85%, 50% 95.8%, 6% 85%, 6% 15%)";

const SUBLINE = "· NATIONAL PARK ·";

// Advance widths of Oswald 700 capitals, in em (measured with canvas measureText in Chrome).
const ADVANCE: Record<string, number> = {
  A: 0.551, B: 0.588, C: 0.563, D: 0.586, E: 0.447, F: 0.434, G: 0.582, H: 0.61, I: 0.301,
  J: 0.349, K: 0.567, L: 0.443, M: 0.704, N: 0.561, O: 0.586, P: 0.571, Q: 0.586, R: 0.6,
  S: 0.514, T: 0.445, U: 0.588, V: 0.526, W: 0.697, X: 0.515, Y: 0.493, Z: 0.433,
  " ": 0.256, ".": 0.244, "–": 0.558, "-": 0.324, "ʻ": 0.203, "'": 0.17,
};
const DEFAULT_ADVANCE = 0.58;

/** Rendered width of `text` in em, including letter-spacing after every glyph. */
function emWidth(text: string, tracking: number): number {
  let w = 0;
  for (const ch of text) w += (ADVANCE[ch] ?? DEFAULT_ADVANCE) + tracking;
  return w;
}

type Lettering = { lines: string[]; fontSize: number; tracking: number };

/**
 * Sets the park name in the band. Short names use the board's single line
 * (19px at xl, 0.14em tracking). A name that would have to shrink below
 * ~70% of that breaks onto two tighter lines at a space or dash, so long
 * names like "Black Canyon of the Gunnison" stay large and nothing clips.
 */
function letterName(name: string, width: number): Lettering {
  const s = width / 190;
  const maxW = width * 0.76;
  const upper = name.toUpperCase();

  const one = Math.min(19 * s, maxW / emWidth(upper, 0.14));
  if (one >= 13 * s) return { lines: [upper], fontSize: one, tracking: 0.14 };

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
  if (!best) return { lines: [upper], fontSize: one, tracking: 0.14 };
  return { lines: best, fontSize: Math.min(14 * s, maxW / bestW), tracking: 0.1 };
}

type PatchProps = {
  slug: string;
  name: string;
  collected: boolean;
  size?: PatchSize;
  className?: string;
};

export function Patch({ slug, name, collected, size = "md", className }: PatchProps) {
  const { w, h } = SIZES[size];
  const s = w / 190;
  const { lines, fontSize, tracking } = letterName(name, w);
  const twoLines = lines.length > 1;

  const wrap: CSSProperties = { width: w, height: h };
  if (collected) {
    wrap.filter = `drop-shadow(0 ${(6 * s).toFixed(1)}px ${(10 * s).toFixed(1)}px rgba(40,30,20,0.18))`;
  } else {
    wrap.filter = "grayscale(1)";
    wrap.opacity = 0.42;
  }

  return (
    <div
      role="img"
      aria-label={`${name} National Park patch${collected ? "" : ", not yet collected"}`}
      className={cn("relative shrink-0 select-none", className)}
      style={wrap}
    >
      <div aria-hidden className="absolute inset-0 bg-white" style={{ clipPath: OUTER }} />
      <div aria-hidden className="absolute inset-0" style={{ clipPath: INNER }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- art is pre-sized by scripts/import-art.ts */}
        <img
          src={patchSrc(slug)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="block size-full object-cover"
        />
        <div
          className="absolute inset-x-0 bottom-0 flex flex-col items-center font-display"
          style={{
            background: "rgba(24,32,30,0.9)",
            // The band ends in the shield point, so its content must clear ~90% of the height.
            // Two-line names get a taller band (68%) rather than smaller type.
            top: twoLines ? "68%" : "74%",
            // sm drops the sub-line, so the name drops a little to sit centred in the band.
            paddingTop: (size === "sm" ? 10 : 6) * s,
            gap: 3 * s,
          }}
        >
          <span
            className="flex flex-col items-center font-bold whitespace-nowrap text-white"
            style={{ fontSize, letterSpacing: `${tracking}em`, lineHeight: twoLines ? 1.08 : 1, marginRight: `-${tracking}em` }}
          >
            {twoLines ? lines.map((line) => <span key={line}>{line}</span>) : lines[0]}
          </span>
          {size !== "sm" && (
            <span
              className="font-semibold whitespace-nowrap"
              style={{ fontSize: 7 * s, letterSpacing: "0.3em", lineHeight: 1, color: "#f2b45c", marginRight: "-0.3em" }}
            >
              {SUBLINE}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
