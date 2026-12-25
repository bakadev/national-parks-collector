"use client";

import { Eye, Lock } from "lucide-react";
import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type NoteSwitchProps = {
  /** Who can see the note now: an eye when it is on the shared page, a lock when it isn't. */
  on: boolean;
  /** The words beside the icon. */
  children: string;
  /** What the switch is called, when the words are a status and not its name. */
  label?: string;
  /** Where the switch stands while a change is on its way; `on` until then. */
  checked?: boolean;
  disabled?: boolean;
  /** Without it the row is only for reading. */
  onChange?(on: boolean): void;
};

/** One note's place on the shared page. */
export function NoteSwitch({ on, children, label, checked = on, disabled, onChange }: NoteSwitchProps) {
  const id = useId();
  const Icon = on ? Eye : Lock;
  const words = (
    <>
      <Icon aria-hidden className="size-4 shrink-0" />
      {children}
    </>
  );
  const wordsClass = cn("flex min-w-0 flex-1 items-center gap-2 text-sm", on ? "font-medium text-primary" : "text-muted-foreground");

  if (!onChange) return <p className={cn(wordsClass, "min-h-8")}>{words}</p>;
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      {label ? (
        // These words say who can see the note, not what a tap does, so only the switch can publish it.
        <>
          <p className={wordsClass}>{words}</p>
          <span id={`${id}-name`} hidden>
            {label}
          </span>
        </>
      ) : (
        <label htmlFor={id} id={`${id}-words`} className={cn(wordsClass, "self-stretch", disabled && "opacity-60")}>
          {words}
        </label>
      )}
      <Switch
        id={id}
        aria-labelledby={label ? `${id}-name` : `${id}-words`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange(next)}
        className="after:-inset-y-3.5"
      />
    </div>
  );
}
