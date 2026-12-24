import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearIntent, rememberIntent, takeIntent } from "./wishlist-intent";

const KEY = "parks-collector:wishlist-intent";
const T0 = new Date("2026-12-24T12:00:00.000Z");
const after = (ms: number) => new Date(T0.getTime() + ms);
const MIN = 60_000;

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("wishlist intent", () => {
  it("hands the park back once", () => {
    rememberIntent("zion", T0);
    expect(takeIntent(after(MIN))).toBe("zion");
    expect(takeIntent(after(MIN))).toBeNull();
  });

  it("lasts 30 minutes, and an expired one is removed", () => {
    rememberIntent("zion", T0);
    expect(takeIntent(after(30 * MIN))).toBe("zion");
    rememberIntent("zion", T0);
    expect(takeIntent(after(30 * MIN + 1000))).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("can be cleared", () => {
    rememberIntent("zion", T0);
    clearIntent();
    expect(takeIntent(T0)).toBeNull();
  });

  it.each([
    ["bad JSON", "{nope"],
    ["null", "null"],
    ["an unknown park", JSON.stringify({ slug: "not-a-park", at: T0.getTime() })],
    ["no time", JSON.stringify({ slug: "zion" })],
    ["a time in the future", JSON.stringify({ slug: "zion", at: after(MIN).getTime() })],
  ])("ignores %s", (_n, raw) => {
    sessionStorage.setItem(KEY, raw);
    expect(takeIntent(T0)).toBeNull();
  });

  it("never throws when storage is unavailable", () => {
    for (const m of ["getItem", "setItem", "removeItem"] as const) {
      vi.spyOn(Storage.prototype, m).mockImplementation(() => {
        throw new Error("denied");
      });
    }
    expect(() => rememberIntent("zion", T0)).not.toThrow();
    expect(() => clearIntent()).not.toThrow();
    expect(takeIntent(T0)).toBeNull();
  });
});
