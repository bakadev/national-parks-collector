import type { CSSProperties } from "react";
import { patchSrc } from "@/lib/art";
import { getPark, parkFullName } from "@/lib/parks";
import { letterName, PATCH_SIZES, type PatchSize } from "@/lib/patch-lettering";
import { cn } from "@/lib/utils";

export { PATCH_SIZES, type PatchSize } from "@/lib/patch-lettering";

// Shield geometry from design/canvas/Main.dc.html (Art kit).
const OUTER = "polygon(50% 1.25%, 97.5% 12.9%, 97.5% 87.1%, 50% 98.75%, 2.5% 87.1%, 2.5% 12.9%)";
const INNER = "polygon(50% 4.17%, 94% 15%, 94% 85%, 50% 95.8%, 6% 85%, 6% 15%)";

const SUBLINE = "· NATIONAL PARK ·";

type PatchProps = {
  slug: string;
  name: string;
  collected: boolean;
  size?: PatchSize;
  className?: string;
};

export function Patch({ slug, name, collected, size = "md", className }: PatchProps) {
  const { w, h } = PATCH_SIZES[size];
  const park = getPark(slug);
  const fullName = park ? parkFullName(park) : `${name} National Park`;
  const s = w / 190;
  const { lines, fontSize, tracking, bandTop } = letterName(name, w);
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
      aria-label={`${fullName} patch${collected ? "" : ", not yet collected"}`}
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
            top: bandTop,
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
