"use client";

import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { LocalStorageStore } from "./local-storage-store";
import { EMPTY_COLLECTION, type CollectionData, type CollectionStore } from "./types";

type CollectionValue = {
  data: CollectionData;
  collected: ReadonlySet<string>;
  /** Parks the account wants to visit. Always empty for guests and shared collections. */
  wishlisted: ReadonlySet<string>;
  hydrated: boolean;
  store: CollectionStore;
};

const CollectionContext = createContext<CollectionValue | null>(null);

export function CollectionProvider({
  store: provided,
  children,
}: {
  store?: CollectionStore;
  children: ReactNode;
}) {
  // Created once; the lazy initializer is safe during SSR (storage falls back to memory).
  const [fallback] = useState(() => (provided ? null : new LocalStorageStore()));
  const store: CollectionStore | null = provided ?? fallback;
  if (!store) throw new Error("CollectionProvider: no store (the fallback store is always created when none is provided)");

  // Wrapped so stores with prototype methods keep their `this`.
  const subscribe = useCallback((l: () => void) => store.subscribe(l), [store]);
  const getSnapshot = useCallback(() => store.getSnapshot(), [store]);
  // The browser's own collection is unknown on the server; a fixed store (a shared link) is not.
  const getServerSnapshot = useCallback(() => store.getServerSnapshot?.() ?? EMPTY_COLLECTION, [store]);
  const data = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [hydrated, setHydrated] = useState(false);
  // Deliberate post-mount flip: `hydrated` must be false for the first (server-matching) render.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(true);
    // A signal that only exists after hydration; the e2e tests wait for it before interacting.
    document.body.dataset.hydrated = "true";
  }, []);

  const collected = useMemo<ReadonlySet<string>>(() => new Set(Object.keys(data.parks)), [data]);
  const wishlisted = useMemo<ReadonlySet<string>>(() => new Set(Object.keys(data.wishlist ?? {})), [data]);
  const value = useMemo(
    () => ({ data, collected, wishlisted, hydrated, store }),
    [data, collected, wishlisted, hydrated, store],
  );

  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>;
}

export function useCollection(): CollectionValue {
  const ctx = useContext(CollectionContext);
  if (!ctx) throw new Error("useCollection must be used within a CollectionProvider");
  return ctx;
}
