import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDb } from "@/test/db";
import { getCollection, mergeCollection, setCollected } from "./collection-repo";
import { findShared, getShare, resetShare, setShareEnabled } from "./share-repo";
import { setDisplayName } from "./profile-repo";

beforeEach(resetDb);

describe("mergeCollection", () => {
  it("keeps the earlier date, adds guest parks, never removes account parks", async () => {
    const { id } = await createTestUser();
    await mergeCollection(id, {
      zion: { collectedAt: "2024-01-01T00:00:00.000Z" },
      arches: { collectedAt: "2023-01-01T00:00:00.000Z" },
    });
    const merged = await mergeCollection(id, {
      zion: { collectedAt: "2025-01-01T00:00:00.000Z" },
      arches: { collectedAt: "2022-01-01T00:00:00.000Z" },
      acadia: { collectedAt: "2021-01-01T00:00:00.000Z" },
    });
    expect(merged.parks.zion.collectedAt).toBe("2024-01-01T00:00:00.000Z");
    expect(merged.parks.arches.collectedAt).toBe("2022-01-01T00:00:00.000Z");
    expect(merged.parks.acadia.collectedAt).toBe("2021-01-01T00:00:00.000Z");
    const again = await mergeCollection(id, {});
    expect(Object.keys(again.parks).sort()).toEqual(["acadia", "arches", "zion"]);
    expect(await getCollection(id)).toEqual(again);
  });

  it("drops unknown parks, fixes bad dates and clamps the future", async () => {
    const { id } = await createTestUser();
    const before = Date.now();
    const result = await mergeCollection(id, {
      "not-a-park": { collectedAt: "2024-01-01T00:00:00.000Z" },
      zion: { collectedAt: "garbage" },
      arches: { collectedAt: "2099-01-01T00:00:00.000Z" },
    });
    expect(Object.keys(result.parks).sort()).toEqual(["arches", "zion"]);
    for (const slug of ["zion", "arches"]) {
      const t = Date.parse(result.parks[slug].collectedAt);
      expect(t).toBeGreaterThanOrEqual(before);
      expect(t).toBeLessThanOrEqual(Date.now());
    }
  });

  it("handles 500 entries", async () => {
    const { id } = await createTestUser();
    const parks: Record<string, { collectedAt: string }> = { zion: { collectedAt: "2024-01-01T00:00:00.000Z" } };
    for (let i = 0; i < 499; i++) parks[`fake-${i}`] = { collectedAt: "2024-01-01T00:00:00.000Z" };
    const result = await mergeCollection(id, parks);
    expect(Object.keys(result.parks)).toEqual(["zion"]);
  });

  it("is a no-op for an empty set", async () => {
    const { id } = await createTestUser();
    expect(await mergeCollection(id, {})).toEqual({ version: 1, parks: {} });
  });
});

describe("setCollected", () => {
  it("removes with null and keeps the first date when collecting twice", async () => {
    const { id } = await createTestUser();
    await setCollected(id, "zion", new Date("2024-01-01T00:00:00.000Z"));
    await setCollected(id, "zion", new Date("2025-01-01T00:00:00.000Z"));
    expect((await getCollection(id)).parks.zion.collectedAt).toBe("2024-01-01T00:00:00.000Z");
    await setCollected(id, "zion", null);
    expect((await getCollection(id)).parks).toEqual({});
  });
});

describe("share", () => {
  it("returns a stable code, and reset invalidates the old one", async () => {
    const { id } = await createTestUser();
    const a = await getShare(id);
    expect(a.code).toMatch(/^[A-Za-z0-9_-]{10}$/);
    expect(a.enabled).toBe(true);
    expect(await getShare(id)).toEqual(a);
    const b = await resetShare(id);
    expect(b.code).not.toBe(a.code);
    expect(await findShared(a.code)).toBeNull();
    expect(await findShared(b.code)).not.toBeNull();
  });

  it("returns null when disabled, and works again when re-enabled", async () => {
    const { id } = await createTestUser();
    const { code } = await getShare(id);
    expect((await setShareEnabled(id, false)).enabled).toBe(false);
    expect(await findShared(code)).toBeNull();
    await setShareEnabled(id, true);
    expect(await findShared(code)).not.toBeNull();
  });

  it("rejects malformed codes", async () => {
    expect(await findShared("\u0000")).toBeNull();
    expect(await findShared("a".repeat(200))).toBeNull();
    expect(await findShared("unknowncode")).toBeNull();
  });

  it("exposes only the name and the dated parks", async () => {
    const { id } = await createTestUser({ name: "Rae Ranger", email: "rae@example.test" });
    await setCollected(id, "zion", new Date("2024-01-01T00:00:00.000Z"));
    const { code } = await getShare(id);
    const shared = await findShared(code);
    expect(Object.keys(shared!).sort()).toEqual(["data", "name"]);
    expect(shared).toEqual({
      name: "Rae Ranger",
      data: { version: 1, parks: { zion: { collectedAt: "2024-01-01T00:00:00.000Z" } } },
    });
    expect(JSON.stringify(shared)).not.toContain("rae@example.test");
  });
});

describe("setDisplayName", () => {
  it("changes the name shown on a shared page", async () => {
    const { id } = await createTestUser({ name: "Old" });
    const { code } = await getShare(id);
    await setDisplayName(id, "New Name");
    expect((await findShared(code))?.name).toBe("New Name");
  });
});
