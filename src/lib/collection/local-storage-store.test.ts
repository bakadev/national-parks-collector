import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { LocalStorageStore } from "./local-storage-store";
import { EMPTY_COLLECTION } from "./types";

const KEY = "parks-collector:v1";
const NOW = new Date("2026-11-14T12:00:00Z");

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

const stored = (slug: string, at = "2026-01-01T00:00:00.000Z") =>
  JSON.stringify({ version: 1, parks: { [slug]: { collectedAt: at } } });

describe("LocalStorageStore", () => {
  const make = (...args: ConstructorParameters<typeof LocalStorageStore>) =>
    new LocalStorageStore(...args);

  it("starts empty with no stored value", () => {
    const { storage } = fakeStorage();
    expect(make(storage).getSnapshot()).toEqual(EMPTY_COLLECTION);
  });

  it("persists under the key and notifies subscribers", () => {
    const { storage, map } = fakeStorage();
    const store = make(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    store.setCollected("zion", true, NOW);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(JSON.parse(map.get(KEY)!)).toEqual({
      version: 1,
      parks: { zion: { collectedAt: NOW.toISOString() } },
    });
    expect(store.getSnapshot().parks.zion.collectedAt).toBe(NOW.toISOString());
  });

  it("keeps snapshot identity stable until a write", () => {
    const { storage } = fakeStorage({ [KEY]: stored("zion") });
    const store = make(storage);
    const a = store.getSnapshot();
    expect(store.getSnapshot()).toBe(a);
    store.setCollected("acadia", true, NOW);
    const b = store.getSnapshot();
    expect(b).not.toBe(a);
    expect(store.getSnapshot()).toBe(b);
  });

  it("does not change identity or notify on a no-op write", () => {
    const { storage } = fakeStorage({ [KEY]: stored("zion") });
    const store = make(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    const a = store.getSnapshot();
    store.setCollected("zion", true, NOW);
    store.setCollected("acadia", false, NOW);
    expect(store.getSnapshot()).toBe(a);
    expect(listener).not.toHaveBeenCalled();
  });

  it("keeps the original collectedAt when re-collecting", () => {
    const { storage } = fakeStorage();
    const store = make(storage);
    store.setCollected("zion", true, NOW);
    store.setCollected("zion", true, new Date("2027-01-01T00:00:00Z"));
    expect(store.getSnapshot().parks.zion.collectedAt).toBe(NOW.toISOString());
  });

  it("removes the entry when un-collecting", () => {
    const { storage, map } = fakeStorage();
    const store = make(storage);
    store.setCollected("zion", true, NOW);
    store.setCollected("zion", false);
    expect(store.getSnapshot().parks).toEqual({});
    expect(JSON.parse(map.get(KEY)!).parks).toEqual({});
  });

  it("ignores unknown slugs", () => {
    const { storage } = fakeStorage();
    const store = make(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    store.setCollected("narnia", true, NOW);
    expect(store.getSnapshot()).toEqual(EMPTY_COLLECTION);
    expect(listener).not.toHaveBeenCalled();
  });

  it("unsubscribe stops notifications", () => {
    const { storage } = fakeStorage();
    const store = make(storage);
    const listener = vi.fn();
    const off = store.subscribe(listener);
    off();
    store.setCollected("zion", true, NOW);
    expect(listener).not.toHaveBeenCalled();
  });

  describe("broken or foreign stored values", () => {
    const cases: Array<[string, string]> = [
      ["invalid JSON", "{not json"],
      ["version 2", JSON.stringify({ version: 2, parks: { zion: { collectedAt: "2026-01-01T00:00:00.000Z" } } })],
      ["a JSON array", "[]"],
      ["JSON null", "null"],
    ];
    it.each(cases)("loads %s as empty without throwing", (_n, raw) => {
      const { storage } = fakeStorage({ [KEY]: raw });
      expect(make(storage).getSnapshot()).toEqual(EMPTY_COLLECTION);
    });

    it("drops unknown slugs and repairs bad dates, without writing back", () => {
      const { storage, map } = fakeStorage({
        [KEY]: JSON.stringify({
          version: 1,
          parks: { narnia: { collectedAt: "2026-01-01T00:00:00.000Z" }, zion: { collectedAt: "nope" } },
        }),
      });
      const before = map.get(KEY);
      const snap = make(storage).getSnapshot();
      expect(snap.parks).toEqual({ zion: { collectedAt: new Date(0).toISOString() } });
      expect(storage.setItem).not.toHaveBeenCalled();
      expect(map.get(KEY)).toBe(before);
    });
  });

  it("works in memory when getItem and setItem throw", () => {
    const boom = () => {
      throw new Error("denied");
    };
    const storage = { getItem: boom, setItem: boom } as unknown as Storage;
    const store = make(storage);
    expect(store.getSnapshot()).toEqual(EMPTY_COLLECTION);
    const listener = vi.fn();
    store.subscribe(listener);
    expect(() => store.setCollected("zion", true, NOW)).not.toThrow();
    expect(store.getSnapshot().parks.zion).toBeDefined();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("works in memory with null storage", () => {
    const store = make(null);
    store.setCollected("zion", true, NOW);
    expect(store.getSnapshot().parks.zion.collectedAt).toBe(NOW.toISOString());
  });

  describe("storage events (other tabs)", () => {
    const area = () => window.localStorage;
    let store: LocalStorageStore;
    let listener: Mock<() => void>;
    beforeEach(() => {
      area().clear();
      store = make(area());
      listener = vi.fn<() => void>();
      store.subscribe(listener);
    });
    afterEach(() => area().clear());
    const fire = (key: string | null, newValue: string | null, storageArea: Storage = area()) =>
      window.dispatchEvent(new StorageEvent("storage", { key, newValue, storageArea }));

    it("updates the snapshot and notifies for the key", () => {
      const before = store.getSnapshot();
      fire(KEY, stored("acadia"));
      expect(listener).toHaveBeenCalledTimes(1);
      expect(store.getSnapshot()).not.toBe(before);
      expect(Object.keys(store.getSnapshot().parks)).toEqual(["acadia"]);
      expect(store.getSnapshot()).toBe(store.getSnapshot());
    });

    it("ignores events for other keys", () => {
      const before = store.getSnapshot();
      fire("other", stored("acadia"));
      expect(listener).not.toHaveBeenCalled();
      expect(store.getSnapshot()).toBe(before);
    });

    it("ignores events from a different storage area", () => {
      const before = store.getSnapshot();
      fire(KEY, stored("acadia"), window.sessionStorage);
      expect(listener).not.toHaveBeenCalled();
      expect(store.getSnapshot()).toBe(before);
    });

    it("resets to empty when storage is cleared (key null)", () => {
      store.setCollected("zion", true, NOW);
      listener.mockClear();
      fire(null, null);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(store.getSnapshot()).toEqual(EMPTY_COLLECTION);
    });

    it("treats a removed key (newValue null) as empty, and bad newValue as empty", () => {
      store.setCollected("zion", true, NOW);
      fire(KEY, null);
      expect(store.getSnapshot()).toEqual(EMPTY_COLLECTION);
      fire(KEY, "{bad");
      expect(store.getSnapshot()).toEqual(EMPTY_COLLECTION);
    });
  });

  describe("listener lifecycle", () => {
    it("attaches on first subscribe and removes after the last unsubscribe", () => {
      const add = vi.spyOn(window, "addEventListener");
      const remove = vi.spyOn(window, "removeEventListener");
      const count = (spy: typeof add) => spy.mock.calls.filter((c) => c[0] === "storage").length;
      const store = make(fakeStorage().storage);
      expect(count(add)).toBe(0);
      const off1 = store.subscribe(() => {});
      const off2 = store.subscribe(() => {});
      expect(count(add)).toBe(1);
      off1();
      expect(count(remove)).toBe(0);
      off2();
      expect(count(remove)).toBe(1);
      add.mockRestore();
      remove.mockRestore();
    });
  });
});
