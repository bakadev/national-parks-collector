export type CollectionData = {
  version: 1;
  parks: Record<string, { collectedAt: string }>;
};

export const EMPTY_COLLECTION: CollectionData = Object.freeze({
  version: 1,
  parks: Object.freeze({}) as Record<string, { collectedAt: string }>,
}) as CollectionData;

/** The seam a database-backed store replaces later. */
export interface CollectionStore {
  /** Must return the same reference until the data changes. */
  getSnapshot(): CollectionData;
  /** What the server (and the hydrating render) shows. Omitted: an empty collection. */
  getServerSnapshot?(): CollectionData;
  subscribe(listener: () => void): () => void;
  setCollected(slug: string, collected: boolean, now?: Date): void;
}
