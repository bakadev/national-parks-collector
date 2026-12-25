import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountApiError, type AccountApi } from "./account-api";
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
  const wishes: Deferred<void>[] = [];
  const wish = () => {
    const d = deferred<void>();
    wishes.push(d);
    return d.promise;
  };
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
    putWishlist: vi.fn<AccountApi["putWishlist"]>(wish),
    removeWishlist: vi.fn<AccountApi["removeWishlist"]>(wish),
    merge: vi.fn<AccountApi["merge"]>(async () => EMPTY_COLLECTION),
  } satisfies AccountApi;
  return { api, loads, puts, removes, wishes };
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
    expect(api.remove).toHaveBeenCalledWith("zion", 0);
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

describe("AccountStore wishlist", () => {
  const listed = (at = OLD): CollectionData => ({ version: 1, parks: {}, wishlist: { zion: { addedAt: at } } });
  const wish = (store: AccountStore) => store.getSnapshot().wishlist;
  const setup = (cached?: CollectionData) => {
    const { storage, map } = fakeStorage(cached ? { [KEY]: JSON.stringify(cached) } : {});
    const fake = fakeApi();
    const onSaveError = vi.fn();
    const store = new AccountStore(USER, fake.api, { storage, onSaveError });
    return { ...fake, map, onSaveError, store };
  };

  it("adds at once, saves with the same date and caches it", () => {
    const { store, api, map } = setup();
    store.setWishlisted("zion", true, NOW);
    expect(wish(store)).toEqual({ zion: { addedAt: ISO } });
    expect(api.putWishlist).toHaveBeenCalledWith("zion", ISO);
    expect(JSON.parse(map.get(KEY) as string)).toEqual(listed(ISO));
  });

  it("removes, leaving no empty wishlist behind", async () => {
    const { store, api, wishes } = setup(listed());
    store.setWishlisted("zion", false);
    expect(store.getSnapshot()).toEqual(data({}));
    expect("wishlist" in store.getSnapshot()).toBe(false);
    expect(api.removeWishlist).toHaveBeenCalledWith("zion");
    wishes[0].resolve();
    await flush();
    expect(wish(store)).toBeUndefined();
  });

  it("rolls back a failed save and reports it", async () => {
    const { store, wishes, onSaveError } = setup();
    store.setWishlisted("zion", true, NOW);
    wishes[0].reject(new Error("500"));
    await flush();
    expect(wish(store)).toBeUndefined();
    expect(onSaveError).toHaveBeenCalledWith("zion");
  });

  it("collecting takes the park off the list; a failed collect puts it back with its date", async () => {
    const { store, puts } = setup(listed());
    store.setCollected("zion", true, NOW);
    expect(store.getSnapshot()).toEqual(data({ zion: { collectedAt: ISO } }));
    puts[0].reject(new Error("500"));
    await flush();
    expect(store.getSnapshot()).toEqual(listed());
  });

  it("un-collecting doesn't put it back", async () => {
    const { store, puts, removes } = setup(listed());
    store.setCollected("zion", true, NOW);
    puts[0].resolve();
    await flush();
    store.setCollected("zion", false);
    removes[0].resolve();
    await flush();
    expect(store.getSnapshot()).toEqual(data({}));
  });

  it("sends quick on, off, on taps one at a time and ends listed", async () => {
    const { store, api, wishes } = setup();
    store.setWishlisted("zion", true, NOW);
    store.setWishlisted("zion", false, NOW);
    store.setWishlisted("zion", true, NOW);
    expect(wishes).toHaveLength(1);
    wishes[0].resolve();
    await flush();
    expect(api.removeWishlist).toHaveBeenCalledTimes(1);
    expect(api.putWishlist).toHaveBeenCalledTimes(1);
    wishes[1].resolve();
    await flush();
    expect(api.putWishlist).toHaveBeenCalledTimes(2);
    wishes[2].resolve();
    await flush();
    expect(wish(store)).toEqual({ zion: { addedAt: ISO } });
  });

  it("a collect waits for the same park's wishlist save", async () => {
    const { store, api, wishes } = setup();
    store.setWishlisted("zion", true, NOW);
    store.setCollected("zion", true, NOW);
    expect(store.getSnapshot()).toEqual(data({ zion: { collectedAt: ISO } }));
    expect(api.put).not.toHaveBeenCalled();
    wishes[0].resolve();
    await flush();
    expect(api.put).toHaveBeenCalledWith("zion", ISO);
  });

  it("ignores collected parks, unknown parks and no-op changes", () => {
    const { store, api } = setup(data({ zion: { collectedAt: OLD } }));
    store.setWishlisted("zion", true, NOW);
    store.setWishlisted("atlantis", true, NOW);
    store.setWishlisted("arches", false, NOW);
    expect(store.getSnapshot()).toEqual(data({ zion: { collectedAt: OLD } }));
    expect(api.putWishlist).not.toHaveBeenCalled();
    expect(api.removeWishlist).not.toHaveBeenCalled();
  });

  it("a refresh that changes only the wishlist notifies listeners", async () => {
    const { store, loads } = setup();
    const listener = vi.fn();
    store.subscribe(listener);
    const done = store.refresh();
    loads[0].resolve(listed());
    await done;
    expect(store.getSnapshot()).toEqual(listed());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("an entry saved during a refresh survives that refresh's older result", async () => {
    const { store, loads, wishes } = setup();
    store.setWishlisted("zion", true, NOW);
    const done = store.refresh();
    wishes[0].resolve();
    await flush();
    loads[0].resolve(data({}));
    await done;
    expect(wish(store)).toEqual({ zion: { addedAt: ISO } });
  });

  it("does nothing once disposed", () => {
    const { store, api } = setup();
    store.dispose();
    store.setWishlisted("zion", true, NOW);
    expect(api.putWishlist).not.toHaveBeenCalled();
  });
});

describe("settled", () => {
  it("resolves once that park's queued saves are done, however they went", async () => {
    const { api, puts } = fakeApi();
    const store = new AccountStore(USER, api, { storage: null });
    await store.settled("zion");
    store.setCollected("zion", true);
    let done = false;
    const wait = store.settled("zion").then(() => (done = true));
    await store.settled("acadia");
    expect(done).toBe(false);
    puts[0].reject(new Error("offline"));
    await wait;
    expect(done).toBe(true);
  });
});

describe("a park with visits", () => {
  it("tells the server how many visits the person agreed to delete", () => {
    const { api } = fakeApi();
    const store = new AccountStore(USER, api, { storage: null });
    store.replace({ version: 1, parks: { zion: { collectedAt: OLD }, acadia: { collectedAt: OLD } } });
    store.setCollected("zion", false, NOW, 3);
    store.setCollected("acadia", false);
    expect(api.remove.mock.calls).toEqual([["zion", 3], ["acadia", 0]]);
  });

  it("comes back when the server refuses, and asks instead of reporting a failure", async () => {
    const { api, removes } = fakeApi();
    const onSaveError = vi.fn();
    const store = new AccountStore(USER, api, { storage: null, onSaveError });
    store.replace({ version: 1, parks: { zion: { collectedAt: OLD } } });
    const asked = vi.fn();
    const stop = store.onHasVisits(asked);
    store.setCollected("zion", false);
    removes[0].reject(new AccountApiError(409, "has-visits", 4));
    await store.settled("zion");
    expect(asked).toHaveBeenCalledWith("zion", 4);
    expect(onSaveError).not.toHaveBeenCalled();
    expect(store.getSnapshot().parks).toHaveProperty("zion");
    // With nobody to ask, it is an ordinary failure.
    stop();
    store.setCollected("zion", false);
    removes[1].reject(new AccountApiError(409, "has-visits", 4));
    await store.settled("zion");
    expect(onSaveError).toHaveBeenCalledWith("zion");
  });
});
