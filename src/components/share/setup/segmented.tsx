"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const segmentedListClass = "flex w-full rounded-full bg-muted p-[3px]";

/** One choice in a segmented row: a radio here, a tab in the preview. `on` is the state variant that marks it chosen. */
export const segmentClass = cn(
  "flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-center text-sm font-semibold text-muted-foreground outline-none select-none",
  "transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
  "data-active:bg-card data-active:text-foreground data-active:shadow-sm data-checked:bg-card data-checked:text-foreground data-checked:shadow-sm",
  "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:hover:text-muted-foreground",
);

export type Segment<T extends string> = { value: T; label: ReactNode; disabled?: boolean; describedBy?: string };

/** A row where one of a few choices is always picked. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  segments,
}: {
  label: string;
  value: T;
  onChange(value: T): void;
  segments: Segment<T>[];
}) {
  return (
    <RadioGroup aria-label={label} value={value} onValueChange={(v) => onChange(v as T)} className={segmentedListClass}>
      {segments.map((s) => (
        <Radio.Root
          key={s.value}
          value={s.value}
          disabled={s.disabled}
          aria-describedby={s.describedBy}
          className={segmentClass}
        >
          {s.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
