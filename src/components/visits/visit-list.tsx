"use client";

import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { visitDateLabel, type Visit } from "@/lib/visits";
import { cn } from "@/lib/utils";
import { NoteSwitch } from "./note-switch";

const action =
  "min-h-11 rounded-full px-2.5 text-sm font-semibold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50";

type VisitListProps = {
  visits: readonly Visit[];
  /** While a visit is being written the others are only for reading. */
  readOnly: boolean;
  onEdit(visit: Visit): void;
  onDelete(visit: Visit): Promise<void>;
  /** Puts the visit's note on the shared page, or takes it off. */
  onShow(visit: Visit, on: boolean): Promise<void>;
  /** Takes focus when the last visit is deleted. */
  focusFallback(): void;
};

/** Every visit with its note, newest first. */
export function VisitList({ visits, readOnly, onEdit, onDelete, onShow, focusFallback }: VisitListProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [asking, setAsking] = useState<{ visit: Visit | null; open: boolean }>({ visit: null, open: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<"delete" | "show" | null>(null);
  // Where a note's switch is headed. The words beside it change only once that is saved.
  const [showing, setShowing] = useState<Record<string, boolean>>({});

  const remove = async (visit: Visit) => {
    const at = visits.indexOf(visit);
    const next = visits[at + 1] ?? visits[at - 1];
    setFailed(null);
    setBusy(visit.id);
    try {
      await onDelete(visit);
      requestAnimationFrame(() => {
        const button = next && listRef.current?.querySelector<HTMLElement>(`[data-visit="${next.id}"] button`);
        if (button) button.focus();
        else focusFallback();
      });
    } catch {
      setFailed("delete");
    } finally {
      setBusy(null);
    }
  };

  const show = async (visit: Visit, on: boolean) => {
    if (visit.id in showing) return;
    setFailed(null);
    setShowing((all) => ({ ...all, [visit.id]: on }));
    try {
      await onShow(visit, on);
    } catch {
      setFailed("show");
    } finally {
      setShowing((all) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== visit.id)));
    }
  };

  return (
    <>
      {failed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {failed === "delete" ? "Couldn’t delete that visit. Try again." : "Couldn’t save that change. Try again."}
        </p>
      )}
      {visits.length > 0 && (
        <ul ref={listRef} className="flex flex-col">
          {visits.map((visit) => {
            const date = visitDateLabel(visit);
            return (
              <li key={visit.id} data-visit={visit.id} className="flex flex-col border-t border-border py-2.5">
                <div className="flex min-h-11 items-center justify-between gap-2">
                  <h3 className="text-base font-semibold">{date}</h3>
                  {!readOnly && (
                    <div className="-mr-2.5 flex shrink-0">
                      <button type="button" aria-label={`Edit ${date}`} onClick={() => onEdit(visit)} className={cn(action, "text-primary")}>
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${date}`}
                        disabled={busy === visit.id}
                        onClick={() => (visit.note ? setAsking({ visit, open: true }) : void remove(visit))}
                        className={cn(action, "text-destructive")}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
                {visit.note && <p className="pb-1.5 text-[15px] leading-normal wrap-anywhere whitespace-pre-line">{visit.note}</p>}
                {visit.note && (
                  <NoteSwitch
                    on={visit.public}
                    checked={showing[visit.id]}
                    label={`Show the note from ${date} on my shared page`}
                    onChange={readOnly ? undefined : (on) => void show(visit, on)}
                  >
                    {visit.public ? "On my shared page" : "Only you can see this"}
                  </NoteSwitch>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={asking.open}
        title="Delete this visit?"
        description="Its note will be deleted too. This can’t be undone."
        keep="Keep visit"
        confirm="Delete visit"
        onKeep={() => setAsking((a) => ({ ...a, open: false }))}
        onConfirm={() => {
          setAsking((a) => ({ ...a, open: false }));
          if (asking.visit) void remove(asking.visit);
        }}
      />
    </>
  );
}
