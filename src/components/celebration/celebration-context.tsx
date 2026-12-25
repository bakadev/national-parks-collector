"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { RemoveParkDialog, type RemovePark } from "@/components/visits/remove-park-dialog";
import { useVisits } from "@/components/visits/visits-context";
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

/** A queued step, tagged with the park whose collect produced it. */
type Queued = { step: CelebrationStep; from: string };

/**
 * One open of the dialog. `index` is the next step to show; past the end means
 * closed. Shown steps are kept so the dialog can still render the last one
 * while it animates out.
 */
type Session = { id: number; steps: Queued[]; index: number };

type CelebrationValue = {
  enqueue(from: string, steps: CelebrationStep[]): void;
  /** Drops the pending steps a collect of `slug` queued (it was un-collected). */
  drop(slug: string): void;
  /** Asks before removing a park, since its visits would go too. */
  askToRemove(park: RemovePark): void;
};

const CelebrationContext = createContext<CelebrationValue | null>(null);

const CLOSED: Session = { id: 0, steps: [], index: 0 };

export function CelebrationProvider({
  children,
  onFinished,
}: {
  children: ReactNode;
  /**
   * Called once when a session closes, with the steps that were actually shown (not skipped ones).
   * Not called when the person leaves by one of its links: they are on their way to another page.
   */
  onFinished?: (shown: CelebrationStep[]) => void;
}) {
  const [session, setSession] = useState<Session>(CLOSED);
  const { collected, store } = useCollection();

  const enqueue = useCallback(
    (from: string, steps: CelebrationStep[]) => {
      if (steps.length === 0) return;
      const tagged = steps.map((step) => ({ step, from }));
      setSession((s) => {
        const parks = store.getSnapshot().parks;
        const showing = s.steps.slice(s.index).some((q) => q.from in parks);
        return showing
          ? { ...s, steps: [...s.steps, ...tagged] } // already showing: append
          : { id: s.id + 1, steps: tagged, index: 0 }; // closed: a fresh open
      });
    },
    [store],
  );

  const drop = useCallback(
    (slug: string) =>
      setSession((s) => {
        const pending = s.steps.slice(s.index);
        if (!pending.some((q) => q.from === slug)) return s;
        return { ...s, steps: [...s.steps.slice(0, s.index), ...pending.filter((q) => q.from !== slug)] };
      }),
    [],
  );

  // Pending steps whose park is no longer collected (e.g. un-collected in another tab) are skipped.
  const shown = session.steps.slice(0, session.index);
  const pending = session.steps.slice(session.index).filter((q) => collected.has(q.from));
  const current = pending[0];

  const advance = () => {
    if (!current) return;
    setSession((s) => {
      const at = s.steps.indexOf(current);
      return at < 0 ? s : { ...s, index: at + 1 };
    });
  };
  const close = useCallback(() => setSession((s) => ({ ...s, index: s.steps.length })), []);

  // Steps seen so far in the session, and the last session already reported.
  const seen = useRef<{ id: number; steps: CelebrationStep[] }>({ id: 0, steps: [] });
  const finishedId = useRef(0);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  });
  useEffect(() => {
    if (current) {
      if (seen.current.id !== session.id) seen.current = { id: session.id, steps: [] };
      if (!seen.current.steps.includes(current.step)) seen.current.steps.push(current.step);
      return;
    }
    if (session.id === 0 || finishedId.current === session.id) return;
    finishedId.current = session.id;
    if (seen.current.id === session.id && seen.current.steps.length > 0) onFinishedRef.current?.(seen.current.steps);
  });

  const leave = () => {
    finishedId.current = session.id;
    close();
  };

  const [removing, setRemoving] = useState<{ park: RemovePark | null; open: boolean }>({ park: null, open: false });
  const askToRemove = useCallback((park: RemovePark) => setRemoving({ park, open: true }), []);
  const doneAsking = () => setRemoving((r) => ({ ...r, open: false }));

  // The server knows of visits this tab hadn't loaded: ask again, with the right number.
  const { reload } = useVisits();
  useEffect(
    () =>
      store.onHasVisits?.((slug, visits) => {
        void reload();
        askToRemove({ slug, visits });
      }),
    [store, reload, askToRemove],
  );

  const value = useMemo(() => ({ enqueue, drop, askToRemove }), [enqueue, drop, askToRemove]);
  const visible = [...shown, ...pending].map((q) => q.step);

  return (
    <CelebrationContext.Provider value={value}>
      {children}
      <CelebrationDialog
        sessionId={session.id}
        steps={visible}
        index={shown.length}
        onAdvance={advance}
        onClose={close}
        onLeave={leave}
      />
      <RemoveParkDialog
        {...removing}
        onKeep={doneAsking}
        onRemove={({ slug, visits }) => {
          doneAsking();
          drop(slug);
          store.setCollected(slug, false, undefined, visits);
        }}
      />
    </CelebrationContext.Provider>
  );
}

const countKnown = (data: CollectionData) => Object.keys(data.parks).filter((slug) => getPark(slug)).length;

const byStateName = (a: string, b: string) =>
  (STATE_NAMES[a] ?? a).localeCompare(STATE_NAMES[b] ?? b);

/**
 * Collect or un-collect a park, asking first when it has visits. Only collecting through `toggle` celebrates:
 * changes from another tab or direct store writes never open the dialog.
 */
export function useCollectAction(): { toggle(slug: string): void; isCollected(slug: string): boolean } {
  const ctx = useContext(CelebrationContext);
  if (!ctx) throw new Error("useCollectAction must be used within a CelebrationProvider");
  const { enqueue, drop, askToRemove } = ctx;
  const { store, collected } = useCollection();
  const { visitsFor } = useVisits();

  const toggle = useCallback(
    (slug: string) => {
      if (!getPark(slug)) return;
      // Read the store synchronously around the write, so rapid clicks each see fresh data.
      const before = store.getSnapshot();
      const wasCollected = slug in before.parks;
      const visits = visitsFor(slug).length;
      if (wasCollected && visits > 0) {
        askToRemove({ slug, visits });
        return;
      }
      store.setCollected(slug, !wasCollected);
      if (wasCollected) {
        // Un-collecting never celebrates: drop anything this park's collect still has queued.
        drop(slug);
        return;
      }

      const after = store.getSnapshot();
      const entry = after.parks[slug];
      if (!entry) return;

      const states = newlyCompletedStates(
        new Set(Object.keys(before.parks)),
        new Set(Object.keys(after.parks)),
      ).sort(byStateName);

      enqueue(slug, [
        { kind: "park", slug, collectedAt: entry.collectedAt, count: countKnown(after) },
        ...newlyUnlocked(before, after).map((m) => ({ kind: "milestone" as const, id: m.id })),
        ...states.map((code) => ({ kind: "state" as const, code })),
      ]);
    },
    [store, enqueue, drop, askToRemove, visitsFor],
  );

  const isCollected = useCallback((slug: string) => collected.has(slug), [collected]);

  return useMemo(() => ({ toggle, isCollected }), [toggle, isCollected]);
}
