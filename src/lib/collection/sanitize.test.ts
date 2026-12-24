import { describe, expect, it } from "vitest";
import { sanitizeCollection } from "./sanitize";
import { EMPTY_COLLECTION } from "./types";

describe("sanitizeCollection", () => {
  it.each([null, "x", [], { version: 2 }, { version: 2, parks: { zion: { collectedAt: "2026-01-01T00:00:00.000Z" } } }, undefined, 42])(
    "returns EMPTY for %j",
    (raw) => {
      expect(sanitizeCollection(raw)).toEqual({ data: EMPTY_COLLECTION, dropped: [] });
    },
  );

  it("returns EMPTY when parks is missing or not an object", () => {
    expect(sanitizeCollection({ version: 1 }).data).toEqual(EMPTY_COLLECTION);
    expect(sanitizeCollection({ version: 1, parks: [] }).data).toEqual(EMPTY_COLLECTION);
    expect(sanitizeCollection({ version: 1, parks: "x" }).data).toEqual(EMPTY_COLLECTION);
  });

  it("keeps valid entries", () => {
    const at = "2026-11-14T12:00:00.000Z";
    const { data, dropped } = sanitizeCollection({ version: 1, parks: { zion: { collectedAt: at } } });
    expect(data).toEqual({ version: 1, parks: { zion: { collectedAt: at } } });
    expect(dropped).toEqual([]);
  });

  it("drops unknown slugs and lists them", () => {
    const { data, dropped } = sanitizeCollection({
      version: 1,
      parks: { narnia: { collectedAt: "2026-01-01T00:00:00.000Z" }, zion: { collectedAt: "2026-01-01T00:00:00.000Z" } },
    });
    expect(Object.keys(data.parks)).toEqual(["zion"]);
    expect(dropped).toEqual(["narnia"]);
  });

  it("replaces an invalid collectedAt with the epoch", () => {
    for (const bad of ["not a date", 5, null, undefined]) {
      const { data } = sanitizeCollection({ version: 1, parks: { zion: { collectedAt: bad } } });
      expect(data.parks.zion.collectedAt).toBe(new Date(0).toISOString());
    }
  });

  it("drops entries that are not objects", () => {
    const { data, dropped } = sanitizeCollection({ version: 1, parks: { zion: "yes", acadia: null } });
    expect(data.parks).toEqual({});
    expect(dropped.sort()).toEqual(["acadia", "zion"]);
  });

  it("ignores extra unknown keys", () => {
    const at = "2026-11-14T12:00:00.000Z";
    const { data } = sanitizeCollection({
      version: 1,
      extra: true,
      parks: { zion: { collectedAt: at, note: "hi" } },
    });
    expect(data).toEqual({ version: 1, parks: { zion: { collectedAt: at } } });
  });

  describe("wishlist", () => {
    const at = "2026-11-14T12:00:00.000Z";
    const wishlist = (w: unknown, parks = {}) => sanitizeCollection({ version: 1, parks, wishlist: w }).data;

    it("keeps valid entries and drops unknown parks and malformed ones", () => {
      expect(wishlist({ zion: { addedAt: at, note: "x" }, narnia: { addedAt: at }, acadia: "yes" })).toEqual({
        version: 1,
        parks: {},
        wishlist: { zion: { addedAt: at } },
      });
    });

    it("drops a park that is also collected", () => {
      const parks = { zion: { collectedAt: at } };
      expect(wishlist({ zion: { addedAt: at } }, parks)).toEqual({ version: 1, parks });
    });

    it("replaces an invalid date with the epoch", () => {
      expect(wishlist({ zion: { addedAt: "nope" } }).wishlist).toEqual({ zion: { addedAt: new Date(0).toISOString() } });
    });

    it.each([undefined, null, [], "x", {}, { narnia: { addedAt: at } }])("leaves the key out for %j", (raw) => {
      expect("wishlist" in wishlist(raw)).toBe(false);
    });
  });
});
