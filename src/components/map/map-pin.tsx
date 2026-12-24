"use client";

import type { CSSProperties, MouseEvent } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Park } from "@/data/parks";
import { parkFullName } from "@/lib/parks";
import { cn } from "@/lib/utils";
import { WISHLIST_LABEL } from "@/lib/wishlist";

export type PinState = "collected" | "wishlist" | "none";

/**
 * The dot's border and middle; the legend draws the same ones. Collected is orange throughout and
 * the wishlist an orange ring, whose width grows with `--pin-dot` so it stays easy to tell from
 * "not yet" at desktop size.
 */
export const PIN_DOT: Record<PinState, string> = {
  collected: "border-[1.5px] border-sunset bg-sunset",
  wishlist: "border-[length:max(1.5px,calc(var(--pin-dot)*0.215))] border-sunset bg-(--map-pin)",
  none: "border-[1.5px] border-(--map-pin-stroke) bg-(--map-pin)",
};

const SPOKEN: Record<PinState, string> = {
  collected: "collected",
  wishlist: WISHLIST_LABEL.toLowerCase(),
  none: "not yet collected",
};

type MapPinProps = {
  park: Park;
  state: PinState;
  /** The park card is open for this pin. */
  active?: boolean;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
  style?: CSSProperties;
};

/**
 * A park pin: a small dot (sized by `--pin-dot`, set on the map) centred in a 44px
 * transparent button. Nearby parks' hit areas overlap, so the button itself stays at
 * z-index auto (no transform: that would make it a stacking context) while every dot sits
 * at z 2: a dot always wins over a neighbour's hit area, and between dots the hovered or
 * focused one rises to z 3.
 */
export function MapPin({ park, state, active = false, onSelect, style }: MapPinProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        type="button"
        data-pin={park.slug}
        aria-label={`${parkFullName(park)}, ${SPOKEN[state]}`}
        onClick={onSelect}
        style={style}
        delay={120}
        className="group/pin absolute -mt-[22px] -ml-[22px] flex size-11 items-center justify-center rounded-full outline-none"
      >
        <span
          aria-hidden
          className={cn(
            "relative z-[2] block size-(--pin-dot) rounded-full shadow-(--shadow-map-pin) transition-[transform,background-color,border-color] duration-200 ease-out",
            "group-hover/pin:z-[3] group-hover/pin:scale-125 group-focus-visible/pin:z-[3] group-focus-visible/pin:scale-125 group-focus-visible/pin:ring-2 group-focus-visible/pin:ring-ring group-focus-visible/pin:ring-offset-2 group-focus-visible/pin:ring-offset-(--map-land)",
            active && "z-[3] scale-125 ring-2 ring-primary ring-offset-1 ring-offset-(--map-land)",
            PIN_DOT[state],
          )}
        />
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={0} className="font-medium">
        {park.name}
      </TooltipContent>
    </Tooltip>
  );
}
