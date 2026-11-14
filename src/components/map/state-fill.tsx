import { patchSrc, PATCH_ASPECT } from "@/lib/art";
import { BADGE_SCALE, MAP, type MapRegionId, type MapState } from "@/lib/map";
import { BADGE_DISC_R, BADGE_RING_W } from "@/lib/map-badge";
import { artFocus, artPlacement, keepsBadge, stateCodeForFips, type StateFill } from "@/lib/state-fills";

// Toning that prints the art into the map: desaturate, then lift toward the paper (light) or
// dim toward the land (dark). Values from the approved exploration (option E).
const TONE = {
  light: { saturate: 0.6, r: [0.78, 0.205], g: [0.78, 0.195], b: [0.76, 0.17] },
  dark: { saturate: 0.62, r: [0.7, 0.035], g: [0.7, 0.04], b: [0.68, 0.035] },
} as const;

const STAR =
  "M0,-3.7 L1.09,-1.5 L3.52,-1.14 L1.76,0.57 L2.18,2.99 L0,1.85 L-2.18,2.99 L-1.76,0.57 L-3.52,-1.14 L-1.09,-1.5Z";

function ToneFilter({ id, tone }: { id: string; tone: (typeof TONE)[keyof typeof TONE] }) {
  return (
    <filter id={id} colorInterpolationFilters="sRGB">
      <feColorMatrix type="saturate" values={String(tone.saturate)} />
      <feComponentTransfer>
        <feFuncR type="linear" slope={tone.r[0]} intercept={tone.r[1]} />
        <feFuncG type="linear" slope={tone.g[0]} intercept={tone.g[1]} />
        <feFuncB type="linear" slope={tone.b[0]} intercept={tone.b[1]} />
      </feComponentTransfer>
    </filter>
  );
}

/** The stitched star badge: a forest disc, a dashed "stitch" ring and a star. */
function Badge({ fips, at: [x, y], scale }: { fips: string; at: [number, number]; scale: number }) {
  return (
    <g data-badge-fips={fips} transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle r={BADGE_DISC_R} fill="var(--map-badge)" stroke="var(--map-badge-ring)" strokeWidth={BADGE_RING_W} />
      <circle r={6.3} fill="none" stroke="var(--map-badge-ink)" strokeWidth={0.7} strokeDasharray="1.3 1.1" />
      <path d={STAR} fill="var(--map-badge-ink)" />
    </g>
  );
}

/**
 * A region's states: land fills, then toned park art for complete states with art (clipped to
 * the state, with a cream inner keyline), then every border, the darker border around complete
 * states, and the stitched badges. Hatch, filters and clip paths get ids from `idPrefix`, so
 * two maps on one page don't clash. Art loads only for states that show it.
 */
export function StateLayers({
  region,
  fills,
  idPrefix,
}: {
  region: MapRegionId;
  fills: Record<string, StateFill>;
  idPrefix: string;
}) {
  const { states } = MAP.regions[region];
  const fillOf = (s: MapState): StateFill | undefined => fills[stateCodeForFips(s.fips) ?? ""];
  const complete = states.filter((s) => fillOf(s));
  const art = complete.flatMap((s) => {
    const f = fillOf(s);
    return f?.kind === "art" ? [{ state: s, slug: f.slug }] : [];
  });
  const stitched = complete.filter((s) => fillOf(s)?.kind === "stitched");

  const id = `${idPrefix}-${region}`;
  const hatch = `${id}-hatch`;
  const toneLight = `${id}-tone-light`;
  const toneDark = `${id}-tone-dark`;
  const clip = (fips: string) => `${id}-clip-${fips}`;

  return (
    <>
      {complete.length > 0 && (
        <defs>
          {stitched.length > 0 && (
            <pattern id={hatch} patternUnits="userSpaceOnUse" width={3.4} height={3.4} patternTransform="rotate(45)">
              <rect width={3.4} height={3.4} fill="var(--map-stitch)" />
              <line x1={0} y1={0} x2={0} y2={3.4} stroke="var(--map-stitch-line)" strokeWidth={0.9} />
            </pattern>
          )}
          {art.length > 0 && (
            <>
              <ToneFilter id={toneLight} tone={TONE.light} />
              <ToneFilter id={toneDark} tone={TONE.dark} />
            </>
          )}
          {art.map(({ state }) => (
            <clipPath key={state.fips} id={clip(state.fips)}>
              <path d={state.d} />
            </clipPath>
          ))}
        </defs>
      )}
      <g>
        {states.map((s) => {
          const kind = fillOf(s)?.kind;
          return (
            <path
              key={s.fips}
              d={s.d}
              data-fips={s.fips}
              data-fill={kind}
              fill={kind === "stitched" ? `url(#${hatch})` : "var(--map-land)"}
            />
          );
        })}
      </g>
      {art.map(({ state, slug }) => {
        const href = patchSrc(slug);
        const box = artPlacement(state.bbox, artFocus(slug, stateCodeForFips(state.fips) ?? ""), PATCH_ASPECT);
        // slice: if a future poster's aspect differs a little, it still covers the box.
        const image = <image href={href} {...box} preserveAspectRatio="xMidYMid slice" />;
        return (
          <g key={state.fips} data-art-fips={state.fips} clipPath={`url(#${clip(state.fips)})`}>
            {/* One filter per theme: filter values can't come from CSS variables. */}
            <g filter={`url(#${toneLight})`} className="dark:hidden">
              {image}
            </g>
            <g filter={`url(#${toneDark})`} className="hidden dark:inline">
              {image}
            </g>
            {/* Clipped to the state, so only the inner half of the 5px stroke shows. */}
            <path
              d={state.d}
              fill="none"
              stroke="var(--map-complete-keyline)"
              strokeWidth={5}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
      <g fill="none" strokeLinejoin="round">
        {states.map((s) => (
          <path key={s.fips} d={s.d} stroke="var(--map-border)" strokeWidth={0.75} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      <g fill="none" strokeLinejoin="round">
        {complete.map((s) => (
          <path
            key={s.fips}
            d={s.d}
            stroke="var(--map-complete-border)"
            strokeWidth={1.1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
      {/* Stitched states, plus insets and small states with art (keepsBadge), get the star badge.
          A state with no room for one (badge: null) shows completion by its fill alone. */}
      {complete.map((s) =>
        s.badge && (fillOf(s)?.kind === "stitched" || keepsBadge(stateCodeForFips(s.fips) ?? "")) ? (
          <Badge key={s.fips} fips={s.fips} at={s.badge} scale={BADGE_SCALE[region]} />
        ) : null,
      )}
    </>
  );
}
