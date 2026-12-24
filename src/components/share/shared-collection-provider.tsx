"use client";

import { useMemo, type ReactNode } from "react";
import { CollectionProvider } from "@/lib/collection/context";
import type { CollectionData, CollectionStore } from "@/lib/collection/types";
import { ViewOnlyProvider } from "@/lib/collection/view-only";
import { orderedCollection } from "@/lib/share";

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
 * `slugs` runs collected first to last. The dates inside are made up to keep that order.
 */
export function SharedCollectionProvider({
  slugs,
  children,
}: {
  slugs: readonly string[];
  children: ReactNode;
}) {
  // `key` stands for the contents, so a new array with the same parks keeps the store.
  const key = slugs.join(",");
  const store = useMemo(() => fixedStore(orderedCollection(key ? key.split(",") : [])), [key]);
  return (
    <CollectionProvider store={store}>
      <ViewOnlyProvider value>{children}</ViewOnlyProvider>
    </CollectionProvider>
  );
}
