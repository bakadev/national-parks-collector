"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Segmented } from "@/components/share/setup/segmented";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AccountApiError } from "@/lib/collection/account-api";
import {
  daysInMonth,
  hasBegun,
  localToday,
  MONTHS,
  noteLength,
  VISIT_FIRST_YEAR,
  VISIT_NOTE_MAX,
  VISITS_PER_PARK,
  type VisitInput,
} from "@/lib/visits";
import { cn } from "@/lib/utils";
import { NoteSwitch } from "./note-switch";
import { changeDraft, draftInput, type Draft, type Precision } from "./visit-draft";

const COUNT_FROM = 400;
const PRECISIONS: { value: Precision; label: string }[] = [
  { value: "day", label: "Exact day" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];

function problem(error: unknown): string {
  if (error instanceof AccountApiError) {
    if (error.status === 401) return "You’re signed out. Copy your note, then sign in to save it.";
    if (error.status === 404) return "This visit was deleted somewhere else. Copy your note to add it again.";
    if (error.code === "full") return `You’ve reached ${VISITS_PER_PARK} visits for this park.`;
  }
  return "Couldn’t save this visit. Try again.";
}

type VisitFormProps = {
  draft: Draft;
  /** The shared page shows visit counts and dates. */
  shown: boolean;
  onChange(draft: Draft): void;
  /** Saves and closes the form. Rejects, leaving it open, when the server didn't save. */
  onSave(input: VisitInput): Promise<void>;
  onCancel(): void;
};

/** Writes one visit. The draft lives with the caller, so turning a phone sideways doesn't lose it. */
export function VisitForm({ draft, shown, onChange, onSave, onCancel }: VisitFormProps) {
  const id = useId();
  const today = localToday();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that opened this is gone. The heading says what opened, and no keyboard covers a phone.
  useEffect(() => heading.current?.focus(), []);
  const length = noteLength(draft.note.trim());

  const change = (next: Parameters<typeof changeDraft>[1]) => {
    setError(null);
    onChange(changeDraft(draft, next));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const input = draftInput(draft);
    if (!hasBegun(input, today)) return setError("That date hasn’t happened yet.");
    if (length > VISIT_NOTE_MAX) return setError(`Notes can be up to ${VISIT_NOTE_MAX} characters.`);
    setError(null);
    setSaving(true);
    try {
      await onSave(input);
    } catch (reason) {
      setError(problem(reason));
      setSaving(false);
      requestAnimationFrame(() => saveButton.current?.focus());
    }
  };

  const range = (from: number, to: number) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + Math.sign(to - from) * i);
  const part = (key: "month" | "day" | "year", label: string, options: [number, string][]) => (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-1.5",
        // Room for "September"; on the narrowest phones it takes a row to itself.
        key === "month" && "flex-[1.55] max-[350px]:basis-full",
        key === "day" && "flex-[0.85]",
      )}
    >
      <label htmlFor={`${id}-${key}`} className="text-sm font-semibold">
        {label}
      </label>
      <Select
        items={options.map(([value, text]) => ({ value, label: text }))}
        value={draft[key]}
        onValueChange={(value, { reason }) => {
          // "none" is the menu resetting itself when its choice goes (the 31st, in February). The draft picks the day.
          if (value !== null && reason !== "none") change({ [key]: value });
        }}
        disabled={saving}
      >
        <SelectTrigger
          id={`${id}-${key}`}
          className="w-full min-w-0 rounded-xl bg-card pr-2 pl-2.5 text-base max-[380px]:text-sm data-[size=default]:h-11 dark:bg-card"
        >
          <SelectValue />
        </SelectTrigger>
        {/* Below the field, not over it, and short enough to show there is more to scroll. */}
        <SelectContent alignItemWithTrigger={false} align="start" className="max-h-[min(var(--available-height),19rem)] min-w-(--anchor-width) w-auto rounded-xl p-1">
          {options.map(([value, text]) => (
            <SelectItem key={value} value={value} className="min-h-11 rounded-lg pl-2.5 text-base md:min-h-9 md:text-sm">
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
  const numbers = (values: number[]) => values.map((n): [number, string] => [n, String(n)]);

  return (
    <form onSubmit={submit} noValidate aria-labelledby={`${id}-title`} className="rounded-2xl border border-border p-4">
      <fieldset disabled={saving} className="flex min-w-0 flex-col gap-4">
        <h3 ref={heading} tabIndex={-1} id={`${id}-title`} className="text-base font-semibold outline-none">
          {draft.id === null ? "New visit" : "Edit visit"}
        </h3>
        <Segmented
          label="How much of the date you remember"
          value={draft.precision}
          onChange={(precision) => change({ precision })}
          segments={PRECISIONS}
        />
        <div className="flex gap-2.5 max-[350px]:flex-wrap">
          {draft.precision !== "year" && part("month", "Month", MONTHS.map((name, i) => [i + 1, name]))}
          {draft.precision === "day" && part("day", "Day", numbers(range(1, daysInMonth(draft.year, draft.month))))}
          {part("year", "Year", numbers(range(today.year, VISIT_FIRST_YEAR)))}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-note`} className="text-sm font-semibold">
            Note (optional)
          </label>
          <Textarea
            id={`${id}-note`}
            value={draft.note}
            onChange={(e) => change({ note: e.target.value })}
            placeholder="What do you want to remember?"
            aria-describedby={`${id}-private`}
            className="max-h-56 min-h-24 rounded-xl bg-card px-3 py-2.5 md:text-base"
          />
          <div className="flex justify-between gap-3 text-[13px] text-muted-foreground">
            <p id={`${id}-private`}>{draft.public ? "Anyone with your link can see this." : "Only you can see this."}</p>
            {length >= COUNT_FROM && (
              <p className={length > VISIT_NOTE_MAX ? "font-semibold text-destructive" : undefined}>{`${length} / ${VISIT_NOTE_MAX}`}</p>
            )}
          </div>
          <NoteSwitch on={draft.public} disabled={saving || draft.note.trim() === ""} onChange={(on) => change({ public: on })}>
            Show on my shared page
          </NoteSwitch>
          {shown && (
            <p className="text-[13px] text-muted-foreground">Your shared page shows your visits, with month and year at most.</p>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <div className="flex gap-2.5">
          <Button type="button" variant="outline" onClick={onCancel} className="h-11 flex-1 rounded-full px-4 font-semibold">
            Cancel
          </Button>
          <Button ref={saveButton} type="submit" className="h-11 flex-1 rounded-full px-4 font-semibold">
            {saving ? "Saving…" : "Save visit"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
