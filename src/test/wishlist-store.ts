import { withWishlist, type CollectionData, type CollectionStore } from "@/lib/collection/types";

const AT = "2026-01-01T00:00:00.000Z";

/** An in-memory store with a wishlist, standing in for the account store. `calls` logs wishlist changes. */
export function wishlistStore(initial: CollectionData = { version: 1, parks: {} }) {
  let data = initial;
  const listeners = new Set<() => void>();
  const calls: [string, boolean][] = [];
  const set = (parks: CollectionData["parks"], wishlist: NonNullable<CollectionData["wishlist"]>) => {
    data = withWishlist(parks, wishlist);
    listeners.forEach((l) => l());
  };
  const store: CollectionStore = {
    getSnapshot: () => data,
    subscribe: (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    setCollected: (slug, on) => {
      const parks = { ...data.parks };
      const wishlist = { ...data.wishlist };
      if (on) {
        parks[slug] = { collectedAt: AT };
        delete wishlist[slug];
      } else delete parks[slug];
      set(parks, wishlist);
    },
    setWishlisted: (slug, on) => {
      calls.push([slug, on]);
      const wishlist = { ...data.wishlist };
      if (on) wishlist[slug] = { addedAt: AT };
      else delete wishlist[slug];
      set(data.parks, wishlist);
    },
  };
  return { store, calls };
}

/** A collection with these parks on the wishlist, the last one newest. */
export function wishlistData(slugs: string[], collected: string[] = []): CollectionData {
  return withWishlist(
    Object.fromEntries(collected.map((s) => [s, { collectedAt: AT }])),
    Object.fromEntries(slugs.map((s, i) => [s, { addedAt: new Date(Date.UTC(2026, 0, i + 1)).toISOString() }])),
  );
}
