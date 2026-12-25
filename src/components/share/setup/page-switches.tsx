"use client";

import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import type { ShareShow } from "@/lib/share";
import { NameRow } from "./name-row";

const ROWS: readonly [keyof ShareShow, string][] = [
  ["map", "Map"],
  ["milestones", "Milestones"],
];

export const rowsClass = "divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card";
export const rowClass = "flex min-h-[52px] items-center justify-between gap-3 px-3.5 py-2";

/** What the shared page shows, wherever its link was sent. */
export function PageSwitches({
  show,
  onChange,
  failed,
}: {
  show: ShareShow;
  onChange(show: Partial<ShareShow>): void;
  failed: boolean;
}) {
  const id = useId();
  return (
    <>
      <div className={rowsClass}>
        <NameRow shown={show.name} onShownChange={(on) => onChange({ name: on })} />
        {ROWS.map(([key, label]) => (
          <div key={key} className={rowClass}>
            <label htmlFor={`${id}-${key}`} className="flex-1 self-stretch content-center text-[15px]">
              {label}
            </label>
            <Switch
              id={`${id}-${key}`}
              checked={show[key]}
              onCheckedChange={(on) => onChange({ [key]: on })}
              className="after:-inset-y-3.5"
            />
          </div>
        ))}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Couldn’t save that change. Try again.
        </p>
      )}
    </>
  );
}
