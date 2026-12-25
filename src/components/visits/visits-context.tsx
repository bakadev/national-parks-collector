"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { useAccount } from "@/components/session-collection-provider";
import { AccountApiError } from "@/lib/collection/account-api";
import { useCollection } from "@/lib/collection/context";
import type { Visit, VisitInput } from "@/lib/visits";
import { visitsApi } from "@/lib/visits-api";
import { LOADING, VisitsStore, type VisitsSnapshot } from "@/lib/visits-store";

export type VisitsValue = {
  /** "off" for a guest, who can't have visits. */
  state: "off" | VisitsSnapshot["state"];
  /** The shared page shows visit counts and dates. False until loaded. */
  shown: boolean;
  /** Newest first; none for a park that isn't collected. */
  visitsFor(slug: string): readonly Visit[];
  /** These three reject when the server didn't save the change, leaving the list as it was. */
  add(slug: string, input: VisitInput): Promise<void>;
  update(id: string, input: VisitInput): Promise<void>;
  remove(id: string): Promise<void>;
  reload(): Promise<void>;
};

const NONE: readonly Visit[] = [];
/** The server's own answer, so a form left open after signing out can say what happened. */
const signedOut = () => Promise.reject(new AccountApiError(401, "signed-out"));
const OFF: VisitsValue = {
  state: "off",
  shown: false,
  visitsFor: () => NONE,
  add: signedOut,
  update: signedOut,
  remove: signedOut,
  reload: () => Promise.resolve(),
};

const VisitsContext = createContext<VisitsValue>(OFF);

const noStore = { subscribe: () => () => {}, getSnapshot: () => LOADING };

/** The signed-in person's visits, for their own eyes. A new person gets a new store, so none carry over. */
export function VisitsProvider({ children }: { children: ReactNode }) {
  const { status, user, ready } = useAccount();
  const { store: parks, collected } = useCollection();
  const userId = user?.id ?? null;
  const store = useMemo(() => (userId ? new VisitsStore(visitsApi) : null), [userId]);
  const { subscribe, getSnapshot } = store ?? noStore;
  const { state, visits, shown } = useSyncExternalStore(subscribe, getSnapshot, () => LOADING);

  useEffect(() => {
    if (!store || !ready) return;
    void store.load();
    window.addEventListener("focus", store.load);
    return () => window.removeEventListener("focus", store.load);
  }, [store, ready]);

  // A removed park takes its visits with it. Ask what is left once the removal has settled, so that collecting
  // it again doesn't bring them back on screen, and a removal that failed doesn't lose them.
  useEffect(() => {
    if (!store) return;
    const gone = Object.keys(store.getSnapshot().visits).filter((slug) => !collected.has(slug));
    if (gone.length > 0) void Promise.all(gone.map((slug) => parks.settled?.(slug))).then(store.load);
  }, [store, parks, collected]);

  const visitsFor = useCallback(
    (slug: string) => (collected.has(slug) ? (visits[slug] ?? NONE) : NONE),
    [visits, collected],
  );

  // Stable on its own: it is subscribed to, and must not change with every visit.
  const reload = useCallback(() => store?.load() ?? Promise.resolve(), [store]);

  const value = useMemo<VisitsValue>(
    () =>
      status === "guest"
        ? OFF
        : {
            state,
            shown,
            visitsFor,
            add: async (slug, input) => {
              // A park collected a moment ago must reach the server first.
              await parks.settled?.(slug);
              return store ? store.add(slug, input) : signedOut();
            },
            update: (id, input) => (store ? store.update(id, input) : signedOut()),
            remove: (id) => (store ? store.remove(id) : signedOut()),
            reload,
          },
    [status, state, shown, visitsFor, parks, store, reload],
  );

  return <VisitsContext.Provider value={value}>{children}</VisitsContext.Provider>;
}

/** Off (not an error) where there is no provider, as on a shared page. */
export function useVisits(): VisitsValue {
  return useContext(VisitsContext);
}
