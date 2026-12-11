import { afterEach, describe, expect, it, vi } from "vitest";
import type { AccountApi } from "./account-api";
import { AccountStore } from "./account-store";
import { EMPTY_COLLECTION, type CollectionData } from "./types";

const USER = "user-1";
const KEY = `parks-collector:account:${USER}`;
const NOW = new Date("2026-12-10T12:00:00Z");
const ISO = NOW.toISOString();
const OLD = "2026-01-01T00:00:00.000Z";

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage = {
    getItem: vi.fn((k: string) => (map.has(k) ? (map.get(k) as string) : null)),
    setItem: vi.fn((k: string, v: string) => void map.set(k, v)),
    removeItem: vi.fn((k: string) => void map.delete(k)),
    clear: vi.fn(() => map.clear()),
    key: vi.fn(() => null),
    get length() {
      return map.size;
    },
  };
  return { storage: storage as unknown as Storage, map };
}

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (v: T) => void;
  reject: (e: unknown) => void;
};
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Each call returns a fresh deferred the test settles by hand. */
function fakeApi() {
  const loads: Deferred<CollectionData>[] = [];
  const puts: Deferred<void>[] = [];
  const removes: Deferred<void>[] = [];
  const api = {
    load: vi.fn(() => {
      const d = deferred<CollectionData>();
      loads.push(d);
      return d.promise;
    }),
    put: vi.fn<AccountApi["put"]>(() => {
      const d = deferred<void>();
      puts.push(d);
      return d.promise;
    }),
    remove: vi.fn<AccountApi["remove"]>(() => {
      const d = deferred<void>();
      removes.push(d);
      return d.promise;
    }),
    merge: vi.fn<AccountApi["merge"]>(async () => EMPTY_COLLECTION),
  } satisfies AccountApi;
  return { api, loads, puts, removes };
}

const data = (parks: CollectionData["parks"]): CollectionData => ({
  version: 1,
  parks,
});
const flush = () => new Promise((r) => setTimeout(r, 0));
const has = (store: AccountStore, slug: string) => slug in store.getSnapshot().parks;

afterEach(() => vi.restoreAllMocks());

describe("AccountStore", () => {
  it("uses a per-user cache key", () => {
    expect(AccountStore.cacheKey(USER)).toBe(KEY);
  });

  it("starts empty without a cache and serves an empty server snapshot", () => {
    const { storage } = fakeStorage();
    const store = new AccountStore(USER, fakeApi().api, { storage });
    expect(store.getSnapshot()).toEqual(EMPTY_COLLECTION);
    expect(store.getServerSnapshot()).toBe(EMPTY_COLLECTION);
  });

  it("paints the cached copy immediately, then refresh() replaces it and rewrites the cache", async () => {
    const { storage, map } = fakeStorage({
      [KEY]: JSON.stringify(
        data({
          zion: { collectedAt: OLD },
          "not-a-park": { collectedAt: OLD },
        }),
      ),
    });
    const { api, loads } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    expect(store.getSnapshot()).toEqual(data({ zion: { collectedAt: OLD } }));
    expect(store.getSnapshot()).toBe(store.getSnapshot());

    const listener = vi.fn();
    store.subscribe(listener);
    const done = store.refresh();
    loads[0].resolve(data({ acadia: { collectedAt: OLD } }));
    await done;

    expect(store.getSnapshot()).toEqual(data({ acadia: { collectedAt: OLD } }));
    expect(JSON.parse(map.get(KEY) as string)).toEqual(data({ acadia: { collectedAt: OLD } }));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("keeps the same snapshot reference when a refresh brings no change", async () => {
    const { storage } = fakeStorage({
      [KEY]: JSON.stringify(data({ zion: { collectedAt: OLD } })),
    });
    const { api, loads } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    const before = store.getSnapshot();
    const listener = vi.fn();
    store.subscribe(listener);
    const done = store.refresh();
    loads[0].resolve(data({ zion: { collectedAt: OLD } }));
    await done;
    expect(store.getSnapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it("setCollected updates the snapshot synchronously and calls put with the same ISO date", () => {
    const { storage, map } = fakeStorage();
    const { api } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    const listener = vi.fn();
    store.subscribe(listener);
    store.setCollected("zion", true, NOW);
    expect(store.getSnapshot().parks.zion).toEqual({ collectedAt: ISO });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(JSON.parse(map.get(KEY) as string).parks.zion).toEqual({
      collectedAt: ISO,
    });
    expect(api.put).toHaveBeenCalledWith("zion", ISO);
  });

  it("a failed put rolls back that park and calls onSaveError", async () => {
    const { storage, map } = fakeStorage();
    const { api, puts } = fakeApi();
    const onSaveError = vi.fn();
    const store = new AccountStore(USER, api, { storage, onSaveError });
    store.setCollected("zion", true, NOW);
    puts[0].reject(new Error("500"));
    await flush();
    expect(has(store, "zion")).toBe(false);
    expect(onSaveError).toHaveBeenCalledWith("zion");
    expect(JSON.parse(map.get(KEY) as string)).toEqual(data({}));
  });

  it("dispose() stops cache writes, listeners and save-error reports", async () => {
    const { storage, map } = fakeStorage();
    const { api, puts, loads } = fakeApi();
    const onSaveError = vi.fn();
    const store = new AccountStore(USER, api, { storage, onSaveError });
    const listener = vi.fn();
    store.subscribe(listener);
    store.setCollected("zion", true, NOW);
    store.setCollected("acadia", true, NOW);
    const refresh = store.refresh();
    listener.mockClear();
    store.dispose();
    map.delete(KEY);
    puts[0].resolve();
    puts[1].reject(new Error("401"));
    loads[0].resolve(data({ yosemite: { collectedAt: OLD } }));
    await refresh;
    await flush();
    expect(map.has(KEY)).toBe(false);
    expect(listener).not.toHaveBeenCalled();
    expect(onSaveError).not.toHaveBeenCalled();
    store.setCollected("arches", true, NOW);
    expect(api.put).toHaveBeenCalledTimes(2);
    expect(map.has(KEY)).toBe(false);
  });

  it("a successful un-collect sends remove and keeps the park off", async () => {
    const { storage } = fakeStorage({
      [KEY]: JSON.stringify(data({ zion: { collectedAt: OLD } })),
    });
    const { api, removes } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    store.setCollected("zion", false);
    expect(has(store, "zion")).toBe(false);
    expect(api.remove).toHaveBeenCalledWith("zion");
    removes[0].resolve();
    await flush();
    expect(has(store, "zion")).toBe(false);
  });

  it("serializes saves per park and rolls back only its own change", async () => {
    const { storage } = fakeStorage();
    const { api, puts, removes } = fakeApi();
    const onSaveError = vi.fn();
    const store = new AccountStore(USER, api, { storage, onSaveError });

    store.setCollected("zion", true, NOW);
    store.setCollected("zion", false);
    expect(has(store, "zion")).toBe(false);
    await flush();
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.remove).not.toHaveBeenCalled();

    puts[0].reject(new Error("500"));
    await flush();
    expect(has(store, "zion")).toBe(false);
    expect(api.remove).toHaveBeenCalledTimes(1);

    removes[0].resolve();
    await flush();
    expect(has(store, "zion")).toBe(false);
    // The un-collect superseded the failed collect, so there is nothing to report.
    expect(onSaveError).not.toHaveBeenCalled();
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.remove).toHaveBeenCalledTimes(1);
  });

  it("does not hold one park's save behind another's", async () => {
    const { storage } = fakeStorage();
    const { api } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    store.setCollected("zion", true, NOW);
    store.setCollected("acadia", true, NOW);
    await flush();
    expect(api.put.mock.calls.map((c) => c[0])).toEqual(["zion", "acadia"]);
  });

  it("refresh() while a save is pending keeps the pending change on top of the server data", async () => {
    const { storage } = fakeStorage();
    const { api, loads, puts } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    store.setCollected("zion", true, NOW);

    const done = store.refresh();
    loads[0].resolve(data({ acadia: { collectedAt: OLD } }));
    await done;
    expect(store.getSnapshot()).toEqual(
      data({ acadia: { collectedAt: OLD }, zion: { collectedAt: ISO } }),
    );

    puts[0].resolve();
    await flush();
    expect(store.getSnapshot()).toEqual(
      data({ acadia: { collectedAt: OLD }, zion: { collectedAt: ISO } }),
    );
  });

  it("a refresh that started before a save finished does not undo that save", async () => {
    const { storage } = fakeStorage();
    const { api, loads, puts } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    store.setCollected("zion", true, NOW);
    const done = store.refresh();
    puts[0].resolve();
    await flush();
    loads[0].resolve(data({})); // read before the put landed
    await done;
    expect(has(store, "zion")).toBe(true);
  });

  it("replace() swaps the server data, keeps pending changes and rewrites the cache", () => {
    const { storage, map } = fakeStorage();
    const { api } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    const listener = vi.fn();
    store.subscribe(listener);
    store.setCollected("zion", true, NOW);
    store.replace(data({ acadia: { collectedAt: OLD } }));
    const expected = data({
      acadia: { collectedAt: OLD },
      zion: { collectedAt: ISO },
    });
    expect(store.getSnapshot()).toEqual(expected);
    expect(JSON.parse(map.get(KEY) as string)).toEqual(expected);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("replace() wins over a refresh that was already in flight", async () => {
    const { storage } = fakeStorage();
    const { api, loads } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    const done = store.refresh();
    const merged = data({ acadia: { collectedAt: OLD }, zion: { collectedAt: OLD } });
    store.replace(merged);
    loads[0].resolve(data({ zion: { collectedAt: OLD } })); // read before the merge
    await done;
    expect(store.getSnapshot()).toEqual(merged);
  });

  it("keeps unknown slugs from the server out of the snapshot and cache", async () => {
    const { storage, map } = fakeStorage();
    const { api, loads } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    const done = store.refresh();
    loads[0].resolve(data({ zion: { collectedAt: OLD }, atlantis: { collectedAt: OLD } }));
    await done;
    expect(store.getSnapshot()).toEqual(data({ zion: { collectedAt: OLD } }));
    store.replace(data({ acadia: { collectedAt: OLD }, atlantis: { collectedAt: OLD } }));
    expect(store.getSnapshot()).toEqual(data({ acadia: { collectedAt: OLD } }));
    expect(JSON.parse(map.get(KEY) as string)).toEqual(data({ acadia: { collectedAt: OLD } }));
  });

  it("ignores unknown slugs and no-op changes (no API call)", () => {
    const { storage } = fakeStorage();
    const { api } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    const before = store.getSnapshot();
    store.setCollected("atlantis", true, NOW);
    store.setCollected("zion", false);
    expect(store.getSnapshot()).toBe(before);
    expect(api.put).not.toHaveBeenCalled();
    expect(api.remove).not.toHaveBeenCalled();
  });

  it("clearCache removes only that user's cached copy", () => {
    const { storage, map } = fakeStorage({ [KEY]: "{}", other: "x" });
    AccountStore.clearCache(USER, storage);
    expect(map.has(KEY)).toBe(false);
    expect(map.get("other")).toBe("x");
  });

  it("survives storage that throws", () => {
    const storage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    } as unknown as Storage;
    const { api } = fakeApi();
    const store = new AccountStore(USER, api, { storage });
    expect(store.getSnapshot()).toEqual(EMPTY_COLLECTION);
    store.setCollected("zion", true, NOW);
    expect(has(store, "zion")).toBe(true);
    expect(() => AccountStore.clearCache(USER, storage)).not.toThrow();
  });
});
