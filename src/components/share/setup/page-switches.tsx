"use client";

import { useId, type ReactNode } from "react";
import { Switch } from "@/components/ui/switch";
import type { ShareShow } from "@/lib/share";
import { NameRow } from "./name-row";

const ROWS: readonly [key: keyof ShareShow, label: string, hint?: string][] = [
  ["map", "Map"],
  ["milestones", "Milestones"],
  ["visits", "Visit counts and dates", "Friends see the month and year at most"],
];

export const rowsClass = "divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card";
export const rowClass = "flex min-h-[52px] items-center justify-between gap-3 px-3.5 py-2";

/** What the shared page shows, wherever its link was sent. */
export function PageSwitches({
  show,
  onChange,
  failed,
  children,
}: {
  show: ShareShow;
  onChange(show: Partial<ShareShow>): void;
  failed: boolean;
  /** More rows, below the switches. */
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <>
      <div className={rowsClass}>
        <NameRow shown={show.name} onShownChange={(on) => onChange({ name: on })} />
        {ROWS.map(([key, label, hint]) => (
          <div key={key} className={rowClass}>
            <label htmlFor={`${id}-${key}`} className="flex-1 self-stretch content-center text-[15px]">
              {label}
              {hint && (
                <span id={`${id}-${key}-hint`} aria-hidden className="block text-sm text-muted-foreground">
                  {hint}
                </span>
              )}
            </label>
            <Switch
              id={`${id}-${key}`}
              aria-label={label}
              aria-describedby={hint && `${id}-${key}-hint`}
              checked={show[key]}
              onCheckedChange={(on) => onChange({ [key]: on })}
              className="after:-inset-y-3.5"
            />
          </div>
        ))}
        {children}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Couldn’t save that change. Try again.
        </p>
      )}
    </>
  );
}
