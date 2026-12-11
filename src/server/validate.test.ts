import { describe, expect, it } from "vitest";
import { cleanDisplayName, knownSlug, normalizeCollectedAt } from "./validate";

describe("knownSlug", () => {
  it("accepts parks and rejects everything else", () => {
    expect(knownSlug("zion")).toBe(true);
    expect(knownSlug("not-a-park")).toBe(false);
    expect(knownSlug(42)).toBe(false);
    expect(knownSlug(undefined)).toBe(false);
  });
});

describe("normalizeCollectedAt", () => {
  const now = new Date("2026-06-01T12:00:00.000Z");
  it("keeps a valid past date", () => {
    expect(normalizeCollectedAt("2024-05-01T00:00:00.000Z", now).toISOString()).toBe("2024-05-01T00:00:00.000Z");
  });
  it("replaces garbage with now", () => {
    expect(normalizeCollectedAt("garbage", now)).toEqual(now);
    expect(normalizeCollectedAt(undefined, now)).toEqual(now);
    expect(normalizeCollectedAt({}, now)).toEqual(now);
  });
  it("clamps the future to now", () => {
    expect(normalizeCollectedAt("2099-01-01T00:00:00.000Z", now)).toEqual(now);
  });
});

describe("cleanDisplayName", () => {
  it("trims", () => expect(cleanDisplayName("  Ada  ")).toBe("Ada"));
  it("is null when empty or not a string", () => {
    expect(cleanDisplayName("   ")).toBeNull();
    expect(cleanDisplayName(7)).toBeNull();
  });
  it("allows 40 characters and rejects 41", () => {
    expect(cleanDisplayName("a".repeat(40))).toBe("a".repeat(40));
    expect(cleanDisplayName("a".repeat(41))).toBeNull();
  });
});
