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
  hydrated: boolean;
  store: CollectionStore;
};

const CollectionContext = createContext<CollectionValue | null>(null);

const getServerSnapshot = (): CollectionData => EMPTY_COLLECTION;

export function CollectionProvider({
  store: provided,
  children,
}: {
  store?: CollectionStore;
  children: ReactNode;
}) {
  // Created once; the lazy initializer is safe during SSR (storage falls back to memory).
  const [fallback] = useState(() => (provided ? null : new LocalStorageStore()));
  const store = provided ?? fallback ?? EMPTY_STORE;

  // Wrapped so stores with prototype methods keep their `this`.
  const subscribe = useCallback((l: () => void) => store.subscribe(l), [store]);
  const getSnapshot = useCallback(() => store.getSnapshot(), [store]);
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
  const value = useMemo(() => ({ data, collected, hydrated, store }), [data, collected, hydrated, store]);

  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>;
}

const EMPTY_STORE: CollectionStore = {
  getSnapshot: getServerSnapshot,
  subscribe: () => () => {},
  setCollected: () => {},
};

export function useCollection(): CollectionValue {
  const ctx = useContext(CollectionContext);
  if (!ctx) throw new Error("useCollection must be used within a CollectionProvider");
  return ctx;
}
