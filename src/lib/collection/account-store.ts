import { getPark } from "@/lib/parks";
import { AccountApiError, type AccountApi } from "./account-api";
import { sanitizeCollection } from "./sanitize";
import { EMPTY_COLLECTION, withWishlist, type CollectionData, type CollectionStore } from "./types";

type Op =
  | { kind: "collect"; slug: string; collected: boolean; collectedAt: string; visitsSeen: number }
  | { kind: "wishlist"; slug: string; on: boolean; addedAt: string };

type Options = {
  storage?: Storage | null;
  onSaveError?: (slug: string) => void;
};

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function apply(data: CollectionData, ops: readonly Op[]): CollectionData {
  if (ops.length === 0) return data;
  const parks = { ...data.parks };
  const wishlist = { ...data.wishlist };
  for (const op of ops) {
    if (op.kind === "wishlist") {
      if (!op.on) delete wishlist[op.slug];
      else if (!(op.slug in parks)) wishlist[op.slug] = { addedAt: op.addedAt };
    } else if (op.collected) {
      parks[op.slug] = { collectedAt: op.collectedAt };
      delete wishlist[op.slug]; // collecting takes it off the list, as the server does
    } else {
      delete parks[op.slug];
    }
  }
  return withWishlist(parks, wishlist);
}

function sameEntries<T>(a: Record<string, T>, b: Record<string, T>, date: (entry: T) => string): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && date(a[k]) === date(b[k]));
}

function sameData(a: CollectionData, b: CollectionData): boolean {
  return (
    sameEntries(a.parks, b.parks, (e) => e.collectedAt) &&
    sameEntries(a.wishlist ?? {}, b.wishlist ?? {}, (e) => e.addedAt)
  );
}

/**
 * The signed-in collection. The snapshot is the last known server state with
 * the still-pending saves applied on top, in order. Saves for one park run one
 * after another; a failed save drops only itself, so the snapshot rolls back
 * exactly that change.
 */
export class AccountStore implements CollectionStore {
  static cacheKey(userId: string): string {
    return `parks-collector:account:${userId}`;
  }

  static clearCache(userId: string, storage?: Storage | null): void {
    try {
      (storage === undefined ? defaultStorage() : storage)?.removeItem(
        AccountStore.cacheKey(userId),
      );
    } catch {
      // Nothing to clear if storage is unavailable.
    }
  }

  private readonly key: string;
  private readonly storage: Storage | null;
  private readonly onSaveError?: (slug: string) => void;
  private readonly listeners = new Set<() => void>();
  private readonly visitListeners = new Set<(slug: string, visits: number) => void>();
  private readonly chains = new Map<string, Promise<void>>();
  private pending: Op[] = [];
  private server: CollectionData;
  private snapshot: CollectionData;
  /** Saves confirmed while a refresh is in flight; replayed onto its (possibly older) result. */
  private confirmed: Op[] = [];
  private refreshes = 0;
  private refreshSeq = 0;
  private disposed = false;

  constructor(
    userId: string,
    private readonly api: AccountApi,
    opts: Options = {},
  ) {
    this.key = AccountStore.cacheKey(userId);
    this.storage = opts.storage === undefined ? defaultStorage() : opts.storage;
    this.onSaveError = opts.onSaveError;
    this.server = this.readCache();
    this.snapshot = this.server;
  }

  getSnapshot = (): CollectionData => this.snapshot;

  getServerSnapshot = (): CollectionData => EMPTY_COLLECTION;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /**
   * Retires the store (on sign-out): saves still in flight may settle, but
   * nothing is written to the cache, reported or announced to listeners again.
   */
  dispose(): void {
    this.disposed = true;
    this.listeners.clear();
    this.visitListeners.clear();
  }

  settled(slug: string): Promise<void> {
    return this.chains.get(slug) ?? Promise.resolve();
  }

  onHasVisits(listener: (slug: string, visits: number) => void): () => void {
    this.visitListeners.add(listener);
    return () => void this.visitListeners.delete(listener);
  }

  setCollected(slug: string, collected: boolean, now: Date = new Date(), visitsSeen = 0): void {
    if (this.disposed || !getPark(slug)) return;
    if (collected === slug in this.snapshot.parks) return;
    this.enqueue({ kind: "collect", slug, collected, collectedAt: now.toISOString(), visitsSeen });
  }

  setWishlisted(slug: string, on: boolean, now: Date = new Date()): void {
    if (this.disposed || !getPark(slug)) return;
    if (on && slug in this.snapshot.parks) return;
    if (on === slug in (this.snapshot.wishlist ?? {})) return;
    this.enqueue({ kind: "wishlist", slug, on, addedAt: now.toISOString() });
  }

  /** Shows a change at once and saves it, after any earlier save for the same park (of either kind). */
  private enqueue(op: Op): void {
    const { slug } = op;
    this.pending.push(op);
    this.recompute();
    // Start at once when the park is idle; otherwise wait for its previous save.
    const prev = this.chains.get(slug);
    const next = prev ? prev.then(() => this.save(op)) : this.save(op);
    this.chains.set(slug, next);
    void next.then(() => {
      if (this.chains.get(slug) === next) this.chains.delete(slug);
    });
  }

  async refresh(): Promise<void> {
    const seq = ++this.refreshSeq;
    const mark = this.confirmed.length;
    this.refreshes++;
    try {
      const data = await this.api.load();
      if (seq !== this.refreshSeq) return; // a newer refresh wins
      this.server = apply(sanitizeCollection(data).data, this.confirmed.slice(mark));
      this.recompute();
    } finally {
      if (--this.refreshes === 0) this.confirmed = [];
    }
  }

  replace(data: CollectionData): void {
    this.refreshSeq++; // a refresh already in flight read older data
    this.server = sanitizeCollection(data).data;
    this.recompute();
  }

  private async save(op: Op): Promise<void> {
    try {
      await this.send(op);
    } catch (error) {
      this.drop(op);
      this.recompute();
      // A later change to the same park supersedes this one: nothing to report.
      if (!this.disposed && !this.pending.some((p) => p.slug === op.slug)) {
        const visits = error instanceof AccountApiError && error.code === "has-visits" ? error.visits : undefined;
        if (visits !== undefined && this.visitListeners.size > 0) this.visitListeners.forEach((l) => l(op.slug, visits));
        else this.onSaveError?.(op.slug);
      }
      return;
    }
    this.drop(op);
    this.server = apply(this.server, [op]);
    if (this.refreshes > 0) this.confirmed.push(op);
    this.recompute();
  }

  private send(op: Op): Promise<void> {
    if (op.kind === "wishlist") {
      return op.on ? this.api.putWishlist(op.slug, op.addedAt) : this.api.removeWishlist(op.slug);
    }
    return op.collected ? this.api.put(op.slug, op.collectedAt) : this.api.remove(op.slug, op.visitsSeen);
  }

  private drop(op: Op): void {
    this.pending = this.pending.filter((p) => p !== op);
  }

  private recompute(): void {
    if (this.disposed) return;
    const next = apply(this.server, this.pending);
    if (sameData(next, this.snapshot)) return;
    this.snapshot = next;
    this.writeCache();
    this.listeners.forEach((l) => l());
  }

  private readCache(): CollectionData {
    try {
      const raw = this.storage?.getItem(this.key);
      return raw == null ? EMPTY_COLLECTION : sanitizeCollection(JSON.parse(raw)).data;
    } catch {
      return EMPTY_COLLECTION;
    }
  }

  private writeCache(): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(this.snapshot));
    } catch {
      // Quota or access errors: keep working in memory.
    }
  }
}
