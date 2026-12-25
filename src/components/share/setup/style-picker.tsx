"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { CardStyle, Feature } from "@/lib/share-card";
import { CardPicture } from "./card-picture";
import { useCardPicture, type PictureRequest } from "./use-card-picture";

const STYLES: readonly CardStyle[] = ["art", "map", "green"];

const styleName = (style: CardStyle, all: boolean) =>
  ({ art: all ? "Patches" : "Close-up", map: "Map", green: all ? "Number" : "Forest" })[style];

/** Three small live pictures to pick a style from. */
export function StylePicker({
  feature,
  style,
  onChange,
  pictureFor,
}: {
  feature: Feature;
  style: CardStyle;
  onChange(style: CardStyle): void;
  pictureFor(style: CardStyle): PictureRequest;
}) {
  return (
    <RadioGroup
      aria-label="Picture style"
      value={style}
      onValueChange={(value) => onChange(value as CardStyle)}
      className="grid grid-cols-3 gap-2.5"
    >
      {STYLES.map((s) => (
        <Radio.Root
          key={s}
          value={s}
          className="flex cursor-pointer flex-col gap-1.5 rounded-xl border-2 border-transparent p-1.5 pb-2 text-center text-sm font-semibold outline-none select-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-muted"
        >
          <StylePicture request={pictureFor(s)} />
          {styleName(s, feature.kind === "all")}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}

function StylePicture({ request }: { request: PictureRequest }) {
  return <CardPicture picture={useCardPicture(request)} size="card" alt="" className="rounded-md ring-1 ring-border" />;
}
