"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useAccount } from "@/components/session-collection-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SHARE_NAME_MAX } from "@/lib/share";

const NAME_ERROR = "Enter a name (up to 40 characters)";
const buttonClass = "h-11 rounded-full px-4 font-semibold";

/** The same rule as the server's `cleanDisplayName`: trimmed, 1 to 40 characters. */
function cleanName(value: string): string | null {
  const name = value.trim();
  return name === "" || [...name].length > SHARE_NAME_MAX ? null : name;
}

/** The name friends see: whether it shows, and what it says. */
export function NameRow({ shown, onShownChange }: { shown: boolean; onShownChange(shown: boolean): void }) {
  const { user } = useAccount();
  const id = useId();
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  // Closing the field hands focus back to the button that opened it.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const name = user?.name ?? "";
  return (
    <div className="px-3.5 py-2">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <label htmlFor={id} className="flex min-w-0 flex-1 flex-col justify-center self-stretch text-[15px]">
          Your name
          {!editing && (
            <span aria-hidden className="truncate text-sm text-muted-foreground">
              {name}
            </span>
          )}
        </label>
        {!editing && (
          <Button
            ref={editButton}
            type="button"
            variant="ghost"
            aria-label="Edit your name"
            onClick={() => setEditing(true)}
            className="h-11 rounded-full px-3 font-semibold text-primary"
          >
            Edit
          </Button>
        )}
        <Switch
          id={id}
          aria-label="Your name"
          checked={shown}
          onCheckedChange={onShownChange}
          className="after:-inset-y-3.5"
        />
      </div>
      {editing && <NameForm name={name} onDone={() => setEditing(false)} />}
    </div>
  );
}

function NameForm({ name, onDone }: { name: string; onDone(): void }) {
  const { refreshUser } = useAccount();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const errorId = useId();
  useEffect(() => field.current?.focus(), []);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const next = cleanName(value);
    if (!next) {
      setError(NAME_ERROR);
      field.current?.focus();
      return;
    }
    if (next === name) return onDone();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/me/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: next }),
      });
      if (!res.ok) throw new Error(`profile ${res.status}`);
      await refreshUser();
      onDone();
    } catch {
      setError("Couldn’t save your name. Try again.");
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={save}
      onKeyDown={(e) => e.key === "Escape" && !busy && onDone()}
      noValidate
      className="flex flex-col gap-2 pt-1 pb-1.5"
    >
      <Input
        ref={field}
        aria-label="Your name"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        autoComplete="name"
        aria-invalid={error === NAME_ERROR || undefined}
        aria-describedby={error ? errorId : undefined}
        className="h-11 rounded-xl"
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className={buttonClass}>
          Save
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onDone} className={buttonClass}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
