export type CollectionData = {
  version: 1;
  parks: Record<string, { collectedAt: string }>;
  /**
   * Parks an account wants to visit; never holds a collected park, and left out when empty.
   * Optional (still version 1), so a tab running older code keeps reading the parks.
   */
  wishlist?: Record<string, { addedAt: string }>;
};

export const EMPTY_COLLECTION: CollectionData = Object.freeze({
  version: 1,
  parks: Object.freeze({}) as Record<string, { collectedAt: string }>,
}) as CollectionData;

/** Collection data with the wishlist left out when it's empty. */
export function withWishlist(
  parks: CollectionData["parks"],
  wishlist: NonNullable<CollectionData["wishlist"]>,
): CollectionData {
  return Object.keys(wishlist).length > 0 ? { version: 1, parks, wishlist } : { version: 1, parks };
}

/** The seam a database-backed store replaces later. */
export interface CollectionStore {
  /** Must return the same reference until the data changes. */
  getSnapshot(): CollectionData;
  /** What the server (and the hydrating render) shows. Omitted: an empty collection. */
  getServerSnapshot?(): CollectionData;
  subscribe(listener: () => void): () => void;
  /** `visitsSeen`: when removing a park, how many of its visits the person agreed to delete with it. */
  setCollected(slug: string, collected: boolean, now?: Date, visitsSeen?: number): void;
  /** Accounts only: guests and shared collections have no wishlist. */
  setWishlisted?(slug: string, on: boolean, now?: Date): void;
  /** Accounts only: resolves once this park's queued saves are done, whether or not they worked. */
  settled?(slug: string): Promise<void>;
  /** Accounts only: called when the server won't remove a park because it has visits nobody mentioned. */
  onHasVisits?(listener: (slug: string, visits: number) => void): () => void;
}
