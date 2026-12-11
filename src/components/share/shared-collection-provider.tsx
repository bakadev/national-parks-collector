"use client";

import { useMemo, type ReactNode } from "react";
import { CollectionProvider } from "@/lib/collection/context";
import type { CollectionData, CollectionStore } from "@/lib/collection/types";
import { ViewOnlyProvider } from "@/lib/collection/view-only";
import { sharedCollection } from "@/lib/share";

/** A store that only ever holds the shared collection. It ignores writes. */
function fixedStore(data: CollectionData): CollectionStore {
  return {
    getSnapshot: () => data,
    getServerSnapshot: () => data,
    subscribe: () => () => {},
    setCollected: () => {},
  };
}

/**
 * Shows a shared collection to everything inside: the map, patches and park cards read these
 * parks instead of the visitor's own collection, which is never read or changed here.
 * `data` carries real collection dates; without it the dates are made up from `slugs`.
 */
export function SharedCollectionProvider({
  slugs,
  data,
  children,
}: {
  slugs: readonly string[];
  data?: CollectionData;
  children: ReactNode;
}) {
  // `key` stands for the contents, so a new object with the same parks keeps the store.
  const key = data ? JSON.stringify(data) : slugs.join(",");
  const store = useMemo(
    () => fixedStore(data ?? sharedCollection(key ? key.split(",") : [])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return (
    <CollectionProvider store={store}>
      <ViewOnlyProvider value>{children}</ViewOnlyProvider>
    </CollectionProvider>
  );
}
