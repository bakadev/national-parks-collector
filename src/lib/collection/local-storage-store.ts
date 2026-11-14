import { getPark } from "@/lib/parks";
import { sanitizeCollection } from "./sanitize";
import { EMPTY_COLLECTION, type CollectionData, type CollectionStore } from "./types";

export const STORAGE_KEY = "parks-collector:v1";

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function parse(raw: string | null): CollectionData {
  if (raw === null) return EMPTY_COLLECTION;
  try {
    return sanitizeCollection(JSON.parse(raw)).data;
  } catch {
    return EMPTY_COLLECTION;
  }
}

export class LocalStorageStore implements CollectionStore {
  private readonly storage: Storage | null;
  private readonly key: string;
  private readonly listeners = new Set<() => void>();
  private snapshot: CollectionData;

  constructor(storage?: Storage | null, key = STORAGE_KEY) {
    this.storage = storage === undefined ? defaultStorage() : storage;
    this.key = key;
    this.snapshot = this.read();
  }

  getSnapshot = (): CollectionData => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.attach();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.detach();
    };
  };

  setCollected(slug: string, collected: boolean, now: Date = new Date()): void {
    if (!getPark(slug)) return;
    const has = slug in this.snapshot.parks;
    if (collected === has) return;
    const parks = { ...this.snapshot.parks };
    if (collected) parks[slug] = { collectedAt: now.toISOString() };
    else delete parks[slug];
    this.snapshot = { version: 1, parks };
    this.write();
    this.emit();
  }

  // The cross-tab listener lives only while someone is subscribed.
  private attach(): void {
    if (typeof window === "undefined") return;
    window.addEventListener("storage", this.onStorage);
    // Catch up on changes made by other tabs before the first subscriber.
    if (!this.storage) return;
    const fresh = this.read();
    if (JSON.stringify(fresh) !== JSON.stringify(this.snapshot)) this.snapshot = fresh;
  }

  private detach(): void {
    if (typeof window === "undefined") return;
    window.removeEventListener("storage", this.onStorage);
  }

  private read(): CollectionData {
    try {
      return parse(this.storage?.getItem(this.key) ?? null);
    } catch {
      return EMPTY_COLLECTION;
    }
  }

  private write(): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(this.snapshot));
    } catch {
      // Quota or access errors: keep working in memory.
    }
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  private onStorage = (e: StorageEvent): void => {
    if (this.storage && e.storageArea !== this.storage) return;
    if (e.key !== null && e.key !== this.key) return;
    this.snapshot = e.key === null ? EMPTY_COLLECTION : parse(e.newValue);
    this.emit();
  };
}
