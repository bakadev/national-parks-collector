import { getPark } from "@/lib/parks";
import type { AccountApi } from "./account-api";
import { sanitizeCollection } from "./sanitize";
import { EMPTY_COLLECTION, type CollectionData, type CollectionStore } from "./types";

type Op = { slug: string; collected: boolean; collectedAt: string };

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
  for (const op of ops) {
    if (op.collected) parks[op.slug] = { collectedAt: op.collectedAt };
    else delete parks[op.slug];
  }
  return { version: 1, parks };
}

function sameParks(a: CollectionData, b: CollectionData): boolean {
  const keys = Object.keys(a.parks);
  if (keys.length !== Object.keys(b.parks).length) return false;
  return keys.every((k) => b.parks[k]?.collectedAt === a.parks[k].collectedAt);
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
  }

  setCollected(slug: string, collected: boolean, now: Date = new Date()): void {
    if (this.disposed || !getPark(slug)) return;
    if (collected === slug in this.snapshot.parks) return;
    const op: Op = { slug, collected, collectedAt: now.toISOString() };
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
      if (op.collected) await this.api.put(op.slug, op.collectedAt);
      else await this.api.remove(op.slug);
    } catch {
      this.drop(op);
      // A later change to the same park supersedes this one: nothing to report.
      if (!this.disposed && !this.pending.some((p) => p.slug === op.slug)) {
        this.onSaveError?.(op.slug);
      }
      this.recompute();
      return;
    }
    this.drop(op);
    this.server = apply(this.server, [op]);
    if (this.refreshes > 0) this.confirmed.push(op);
    this.recompute();
  }

  private drop(op: Op): void {
    this.pending = this.pending.filter((p) => p !== op);
  }

  private recompute(): void {
    if (this.disposed) return;
    const next = apply(this.server, this.pending);
    if (sameParks(next, this.snapshot)) return;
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
