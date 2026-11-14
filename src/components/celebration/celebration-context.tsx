"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { STATE_NAMES } from "@/data/states";
import { useCollection } from "@/lib/collection/context";
import type { CollectionData } from "@/lib/collection/types";
import { newlyUnlocked, type MilestoneId } from "@/lib/milestones";
import { getPark } from "@/lib/parks";
import { newlyCompletedStates } from "@/lib/states";
import { CelebrationDialog } from "./celebration-dialog";

export type CelebrationStep =
  /** `count`: parks collected right after this action (for "park {count} of 63"). */
  | { kind: "park"; slug: string; collectedAt: string; count: number }
  | { kind: "milestone"; id: MilestoneId }
  | { kind: "state"; code: string };

/**
 * One open of the dialog. `index` past the end means closed; the steps are kept
 * so the dialog can still render the last step while it animates out.
 */
type Session = { id: number; steps: CelebrationStep[]; index: number };

type CelebrationValue = { enqueue(steps: CelebrationStep[]): void };

const CelebrationContext = createContext<CelebrationValue | null>(null);

const CLOSED: Session = { id: 0, steps: [], index: 0 };

export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(CLOSED);

  const enqueue = useCallback((steps: CelebrationStep[]) => {
    if (steps.length === 0) return;
    setSession((s) =>
      s.index < s.steps.length
        ? { ...s, steps: [...s.steps, ...steps] } // already showing: append
        : { id: s.id + 1, steps, index: 0 }, // closed: a fresh open
    );
  }, []);

  const advance = useCallback(() => setSession((s) => ({ ...s, index: s.index + 1 })), []);
  const close = useCallback(() => setSession((s) => ({ ...s, index: s.steps.length })), []);

  const value = useMemo(() => ({ enqueue }), [enqueue]);

  return (
    <CelebrationContext.Provider value={value}>
      {children}
      <CelebrationDialog
        sessionId={session.id}
        steps={session.steps}
        index={session.index}
        onAdvance={advance}
        onClose={close}
      />
    </CelebrationContext.Provider>
  );
}

const countKnown = (data: CollectionData) => Object.keys(data.parks).filter((slug) => getPark(slug)).length;

const byStateName = (a: string, b: string) =>
  (STATE_NAMES[a] ?? a).localeCompare(STATE_NAMES[b] ?? b);

/**
 * Collect or un-collect a park. Only collecting through `toggle` celebrates:
 * changes from another tab or direct store writes never open the dialog.
 */
export function useCollectAction(): { toggle(slug: string): void; isCollected(slug: string): boolean } {
  const ctx = useContext(CelebrationContext);
  if (!ctx) throw new Error("useCollectAction must be used within a CelebrationProvider");
  const { enqueue } = ctx;
  const { store, collected } = useCollection();

  const toggle = useCallback(
    (slug: string) => {
      if (!getPark(slug)) return;
      // Read the store synchronously around the write, so rapid clicks each see fresh data.
      const before = store.getSnapshot();
      const wasCollected = slug in before.parks;
      store.setCollected(slug, !wasCollected);
      if (wasCollected) return;

      const after = store.getSnapshot();
      const entry = after.parks[slug];
      if (!entry) return;

      const states = newlyCompletedStates(
        new Set(Object.keys(before.parks)),
        new Set(Object.keys(after.parks)),
      ).sort(byStateName);

      enqueue([
        { kind: "park", slug, collectedAt: entry.collectedAt, count: countKnown(after) },
        ...newlyUnlocked(before, after).map((m) => ({ kind: "milestone" as const, id: m.id })),
        ...states.map((code) => ({ kind: "state" as const, code })),
      ]);
    },
    [store, enqueue],
  );

  const isCollected = useCallback((slug: string) => collected.has(slug), [collected]);

  return useMemo(() => ({ toggle, isCollected }), [toggle, isCollected]);
}
