"use client";

import type { CSSProperties, MouseEvent, Ref } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Park } from "@/data/parks";
import { cn } from "@/lib/utils";

type MapPinProps = {
  park: Park;
  collected: boolean;
  /** The park card is open for this pin. */
  active?: boolean;
  onSelect: (event: MouseEvent<HTMLButtonElement>) => void;
  style?: CSSProperties;
  ref?: Ref<HTMLButtonElement>;
};

/**
 * A park pin: a small dot (sized by `--pin-dot`, set on the map) centred in a 44px
 * transparent button. Nearby parks' hit areas overlap, so the button itself stays at
 * z-index auto (no transform: that would make it a stacking context) while every dot sits
 * at z 2: a dot always wins over a neighbour's hit area, and between dots the hovered or
 * focused one rises to z 3.
 */
export function MapPin({ park, collected, active = false, onSelect, style, ref }: MapPinProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        ref={ref}
        type="button"
        data-pin={park.slug}
        aria-label={`${park.name} National Park, ${collected ? "collected" : "not yet collected"}`}
        onClick={onSelect}
        style={style}
        delay={120}
        className="group/pin absolute -mt-[22px] -ml-[22px] flex size-11 cursor-pointer items-center justify-center rounded-full outline-none"
      >
        <span
          aria-hidden
          className={cn(
            "relative z-[2] block size-(--pin-dot) rounded-full border-[1.5px] shadow-[0_1px_2px_rgba(40,30,20,0.35)] transition-[transform,background-color,border-color] duration-200 ease-out",
            "group-hover/pin:z-[3] group-hover/pin:scale-125 group-focus-visible/pin:z-[3] group-focus-visible/pin:scale-125 group-focus-visible/pin:ring-2 group-focus-visible/pin:ring-ring group-focus-visible/pin:ring-offset-2 group-focus-visible/pin:ring-offset-(--map-land)",
            active && "z-[3] scale-125 ring-2 ring-primary ring-offset-1 ring-offset-(--map-land)",
            collected
              ? "border-(--map-pin-collected-stroke) bg-sunset"
              : "border-(--map-pin-stroke) bg-(--map-pin)",
          )}
        />
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={0} className="font-medium">
        {park.name}
      </TooltipContent>
    </Tooltip>
  );
}
