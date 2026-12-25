import { useId } from "react";
import { patchSrc, PATCH_ASPECT } from "@/lib/art";
import { STATE_FIPS } from "@/data/states";
import { MAP } from "@/lib/map";
import { artFocus, artPlacement, type StateFill } from "@/lib/state-fills";

/** A completed state cut out of its park's art, or in the map's green when it has none. */
export function StateArt({ code, fill, size }: { code: string; fill: StateFill | undefined; size: number }) {
  const clip = useId();
  const state = Object.values(MAP.regions)
    .flatMap((r) => r.states)
    .find((s) => s.fips === STATE_FIPS[code]);
  if (!state) return null;
  const [x, y, w, h] = state.bbox;
  const side = Math.max(w, h) * 1.06;
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox={`${x - (side - w) / 2} ${y - (side - h) / 2} ${side} ${side}`}
      strokeLinejoin="round"
    >
      {fill?.kind === "art" ? (
        <>
          <clipPath id={clip}>
            <path d={state.d} />
          </clipPath>
          <image
            href={patchSrc(fill.slug)}
            {...artPlacement(state.bbox, artFocus(fill.slug, code), PATCH_ASPECT)}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clip})`}
          />
        </>
      ) : (
        <path d={state.d} fill="var(--map-stitch)" />
      )}
      <path d={state.d} fill="none" stroke="#fff" strokeWidth={side * 0.026} />
      <path d={state.d} fill="none" stroke="var(--map-complete-border)" strokeWidth={side * 0.01} />
    </svg>
  );
}
