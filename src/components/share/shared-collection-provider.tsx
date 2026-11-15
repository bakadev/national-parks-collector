"use client";

import { useMemo, type ReactNode } from "react";
import { CollectionProvider } from "@/lib/collection/context";
import type { CollectionStore } from "@/lib/collection/types";
import { ViewOnlyProvider } from "@/lib/collection/view-only";
import { sharedCollection } from "@/lib/share";

/** A store that only ever holds the shared collection. It ignores writes. */
function fixedStore(slugs: readonly string[]): CollectionStore {
  const data = sharedCollection(slugs);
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
 */
export function SharedCollectionProvider({ slugs, children }: { slugs: readonly string[]; children: ReactNode }) {
  const key = slugs.join(",");
  // `key` stands for the list's contents, so a new array with the same parks keeps the store.
  const store = useMemo(() => fixedStore(key ? key.split(",") : []), [key]);
  return (
    <CollectionProvider store={store}>
      <ViewOnlyProvider value>{children}</ViewOnlyProvider>
    </CollectionProvider>
  );
}
