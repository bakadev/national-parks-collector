// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientAddress, createAtOnceLimit, createRateLimit } from "./request-limits";

const from = (forwarded?: string) => new Request("http://x/", { headers: forwarded ? { "x-forwarded-for": forwarded } : {} });

describe("clientAddress", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is the one address the proxy forwards", () => {
    expect(clientAddress(from("203.0.113.7"))).toBe("203.0.113.7");
  });

  it("is the address the proxy added last, not one the visitor made up", () => {
    expect(clientAddress(from("198.51.100.1, 203.0.113.7"))).toBe("203.0.113.7");
    expect(clientAddress(from("nonsense, 203.0.113.7"))).toBe("203.0.113.7");
  });

  it("counts a whole IPv6 home network as one, since one visitor has all of it", () => {
    expect(clientAddress(from("2001:db8:1:2::a"))).toBe(clientAddress(from("2001:db8:1:2:ffff::b")));
    expect(clientAddress(from("2001:db8:1:2::a"))).not.toBe(clientAddress(from("2001:db8:1:3::a")));
  });

  it("puts everyone without a usable address together", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(clientAddress(from())).toBe(clientAddress(from("nonsense")));
  });
});

describe("createRateLimit", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("lets `most` through, then says how many seconds to wait, for that address only", () => {
    const take = createRateLimit({ most: 2, everyMs: 10_000 });
    expect([take("a"), take("a")]).toEqual([0, 0]);
    vi.advanceTimersByTime(3_500);
    expect(take("a")).toBe(7);
    expect(take("b")).toBe(0);
    vi.advanceTimersByTime(6_500);
    expect(take("a")).toBe(0);
  });

  it("remembers a limited number of addresses, dropping the oldest", () => {
    const take = createRateLimit({ most: 1, everyMs: 10_000, mostKept: 2 });
    take("a");
    take("b");
    take("c");
    expect(take("c")).toBeGreaterThan(0);
    expect(take("a")).toBe(0);
  });
});

describe("createAtOnceLimit", () => {
  it("holds places until they are given back, once each", () => {
    const enter = createAtOnceLimit(2);
    const leave = enter("a");
    expect(enter("a")).not.toBeNull();
    expect(enter("a")).toBeNull();
    expect(enter("b")).not.toBeNull();
    leave!();
    leave!();
    expect(enter("a")).not.toBeNull();
    expect(enter("a")).toBeNull();
  });
});
