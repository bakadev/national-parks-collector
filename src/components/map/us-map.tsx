"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { MapPin } from "@/components/map/map-pin";
import { INSET_LAYOUT, INSET_ORDER } from "@/components/map/inset-layout";
import { ResponsiveParkCard } from "@/components/map/park-card";
import { StateLayers } from "@/components/map/state-fill";
import { ZoomPane, type ZoomPaneHandle } from "@/components/map/zoom-pane";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PARKS, type Park } from "@/data/parks";
import { DESKTOP_QUERY } from "@/hooks/use-is-desktop";
import { useCollection } from "@/lib/collection/context";
import { MAP, type MapRegionId } from "@/lib/map";
import { stateFills } from "@/lib/state-fills";
import { cn } from "@/lib/utils";

type PinEntry = { park: Park } & (typeof MAP.pins)[string];

/** Pins per region, west to east, so focus order and overlap stacking follow the map. */
const PINS_BY_REGION: Record<MapRegionId, PinEntry[]> = (() => {
  const out: Record<MapRegionId, PinEntry[]> = { lower48: [], ak: [], hi: [], as: [], vi: [] };
  for (const park of PARKS) {
    const pin = MAP.pins[park.slug];
    if (pin) out[pin.region].push({ park, ...pin });
  }
  for (const list of Object.values(out)) list.sort((a, b) => a.x - b.x || a.y - b.y);
  return out;
})();

type Card = { slug: string | null; open: boolean; seq: number; from: "pin" | "external" };

type USMapProps = {
  /** Controlled selection: set a slug (e.g. from search) to open its card; null closes it. */
  selected?: string | null;
  onSelectedChange?: (slug: string | null) => void;
  className?: string;
};

/**
 * The illustrated map: states as SVG paths (complete states show toned park art or a stitched
 * green, see state-fill.tsx), a paper texture, and a pin button per park. Pins open the park
 * card (popover on desktop, sheet on phones). On phones the lower 48 zoom inside their own box
 * (zoom-pane.tsx).
 */
export function USMap({ selected, onSelectedChange, className }: USMapProps) {
  const { data, collected, wishlisted } = useCollection();
  // SVG ids (hatch, filters, clip paths) unique to this map instance.
  const uid = `map${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const rootRef = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const zoomRef = useRef<ZoomPaneHandle>(null);
  const [card, setCard] = useState<Card>({ slug: null, open: false, seq: 0, from: "pin" });

  // Follow the controlled `selected` prop (adjusting state during render, not in an effect).
  const [seenSelected, setSeenSelected] = useState(selected);
  if (selected !== seenSelected) {
    setSeenSelected(selected);
    if (selected) setCard((c) => ({ slug: selected, open: true, seq: c.seq + 1, from: "external" }));
    else if (selected === null) setCard((c) => ({ ...c, open: false }));
  }

  // Empty on the server and during hydration (the store's server snapshot), so fills appear after.
  const fills = useMemo(() => stateFills(data), [data]);

  const pinEl = (slug: string | null) =>
    slug ? rootRef.current?.querySelector<HTMLElement>(`[data-pin="${slug}"]`) ?? null : null;

  // Opened from outside (search): remember where focus was, and bring the pin into view.
  useLayoutEffect(() => {
    if (!card.open || card.from !== "external") return;
    const active = document.activeElement;
    returnTo.current = active instanceof HTMLElement && active !== document.body ? active : pinEl(card.slug);
    const pin = pinEl(card.slug);
    // Phones: if the map is zoomed in, pan it to the pin.
    if (pin) zoomRef.current?.reveal(pin);
    if (pin && window.matchMedia(DESKTOP_QUERY).matches) {
      const r = pin.getBoundingClientRect();
      if (r.top < 80 || r.bottom > window.innerHeight - 80) {
        pin.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per open
  }, [card.seq]);

  const openFromPin = (slug: string) => (event: MouseEvent<HTMLButtonElement>) => {
    returnTo.current = event.currentTarget;
    setSeenSelected(slug);
    setCard((c) => ({ slug, open: true, seq: c.seq + 1, from: "pin" }));
    onSelectedChange?.(slug);
  };

  const onOpenChange = (open: boolean) => {
    if (open) return;
    setSeenSelected(selected === undefined ? undefined : null);
    setCard((c) => ({ ...c, open: false }));
    onSelectedChange?.(null);
  };

  const region = (id: MapRegionId) => {
    const { viewBox } = MAP.regions[id];
    const [w, h] = viewBox;
    const leaders = PINS_BY_REGION[id].filter((p) => p.x !== p.ax || p.y !== p.ay);
    return (
      <div className="relative">
        <svg viewBox={`0 0 ${w} ${h}`} className="block h-auto w-full overflow-visible" aria-hidden>
          <StateLayers region={id} fills={fills} idPrefix={uid} />
          {leaders.map((p) => (
            <g key={p.park.slug} fill="var(--map-pin-stroke)" stroke="var(--map-pin-stroke)">
              <line x1={p.ax} y1={p.ay} x2={p.x} y2={p.y} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              <circle cx={p.ax} cy={p.ay} r={1.6} stroke="none" />
            </g>
          ))}
        </svg>
        {PINS_BY_REGION[id].map((p) => (
          <MapPin
            key={p.park.slug}
            park={p.park}
            state={collected.has(p.park.slug) ? "collected" : wishlisted.has(p.park.slug) ? "wishlist" : "none"}
            active={card.open && card.slug === p.park.slug}
            onSelect={openFromPin(p.park.slug)}
            style={{ left: `${(p.x / w) * 100}%`, top: `${(p.y / h) * 100}%` }}
          />
        ))}
      </div>
    );
  };

  return (
    <TooltipProvider delay={120}>
      <div
        ref={rootRef}
        role="group"
        aria-label="Map of the 63 national parks"
        className={cn(
          "@container relative isolate overflow-hidden rounded-[18px] bg-(--map-water) [--pin-dot:clamp(7px,1.15cqw,14px)]",
          className,
        )}
      >
        {/* Under lg the padding keeps edge pins' (Acadia, Redwood, North Cascades) 44px hit
            areas inside the rounded clip, and Dry Tortugas' clear of the inset grid. */}
        <ZoomPane
          ref={zoomRef}
          aspect={MAP.regions.lower48.viewBox[1] / MAP.regions.lower48.viewBox[0]}
          contentClassName="relative px-3 pt-3.5 pb-5 lg:p-[1.5%]" /* lg: LOWER48_PAD */
        >
          {region("lower48")}
        </ZoomPane>
        <div className="grid grid-cols-2 gap-2.5 px-3 pb-3 lg:pointer-events-none lg:absolute lg:inset-0 lg:block lg:p-0">
          {INSET_ORDER.map((id) => {
            const { label, left, right, bottom, width } = INSET_LAYOUT[id];
            const place = {
              "--inset-left": left === undefined ? "auto" : `${left}%`,
              "--inset-right": right === undefined ? "auto" : `${right}%`,
              "--inset-bottom": `${bottom}%`,
              "--inset-width": `${width}%`,
            } as CSSProperties;
            return (
              <div
                key={id}
                style={place}
                className="flex flex-col rounded-[10px] border-[1.5px] border-(--map-inset-border) bg-(--map-inset) lg:pointer-events-auto lg:absolute lg:right-(--inset-right) lg:bottom-(--inset-bottom) lg:left-(--inset-left) lg:w-(--inset-width)"
              >
                <div className="px-[6%] pt-[6%]">{region(id)}</div>
                <p className="px-2.5 pt-1 pb-2 text-[9px] leading-none font-semibold tracking-[0.14em] whitespace-nowrap text-(--map-label) uppercase lg:px-2 lg:tracking-[0.12em]">
                  {label}
                </p>
              </div>
            );
          })}
        </div>
        {/* Paper texture over land and water, under the pins' stacking context. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- decorative, pre-sized webp */}
        <img
          src="/art/map-texture.webp"
          alt=""
          aria-hidden
          draggable={false}
          className="pointer-events-none absolute inset-0 z-0 size-full object-cover opacity-(--map-texture-opacity) mix-blend-multiply"
        />
      </div>
      <ResponsiveParkCard
        slug={card.slug}
        open={card.open}
        onOpenChange={onOpenChange}
        anchor={() => pinEl(card.slug)}
        returnFocus={() => returnTo.current}
      />
    </TooltipProvider>
  );
}
