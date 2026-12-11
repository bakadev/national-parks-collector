import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDb } from "@/test/db";
import { bindSignupMerge, getCollection, grantSignupMerge, mergeSignupCollection, setCollected } from "./collection-repo";
import { testDb } from "@/test/db";
import { session } from "./db/schema";
import { findShared, getShare, resetShare, setShareEnabled } from "./share-repo";
import { setDisplayName } from "./profile-repo";

beforeEach(resetDb);

/** A session row for a user (the merge allowance is bound to one). */
async function addSession(userId: string): Promise<string> {
  const id = `s-${userId}-${Math.random().toString(36).slice(2)}`;
  await testDb()
    .insert(session)
    .values({ id, userId, token: id, expiresAt: new Date(Date.now() + 86_400_000) });
  return id;
}

const sessions = new Map<string, string>();

/** A user with a fresh signup-merge allowance, bound to their signup session. */
async function newUser(): Promise<{ id: string }> {
  const u = await createTestUser();
  await grantSignupMerge(u.id);
  const sid = await addSession(u.id);
  await bindSignupMerge(u.id, sid);
  sessions.set(u.id, sid);
  return u;
}

/** The merge, for a user known to hold an allowance. */
async function mergeCollection(id: string, parks: Record<string, { collectedAt: string }>) {
  const result = await mergeSignupCollection(id, sessions.get(id)!, parks);
  if (!result) throw new Error("merge refused");
  return result;
}

describe("mergeSignupCollection", () => {
  it("keeps the earlier date, adds guest parks, never removes account parks", async () => {
    const { id } = await newUser();
    await setCollected(id, "zion", new Date("2024-01-01T00:00:00.000Z"));
    await setCollected(id, "arches", new Date("2023-01-01T00:00:00.000Z"));
    const merged = await mergeCollection(id, {
      zion: { collectedAt: "2025-01-01T00:00:00.000Z" },
      arches: { collectedAt: "2022-01-01T00:00:00.000Z" },
      acadia: { collectedAt: "2021-01-01T00:00:00.000Z" },
    });
    expect(merged.parks.zion.collectedAt).toBe("2024-01-01T00:00:00.000Z");
    expect(merged.parks.arches.collectedAt).toBe("2022-01-01T00:00:00.000Z");
    expect(merged.parks.acadia.collectedAt).toBe("2021-01-01T00:00:00.000Z");
    expect(Object.keys(merged.parks).sort()).toEqual(["acadia", "arches", "zion"]);
    expect(await getCollection(id)).toEqual(merged);
  });

  it("drops unknown parks, fixes bad dates and clamps the future", async () => {
    const { id } = await newUser();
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
    const { id } = await newUser();
    const parks: Record<string, { collectedAt: string }> = { zion: { collectedAt: "2024-01-01T00:00:00.000Z" } };
    for (let i = 0; i < 499; i++) parks[`fake-${i}`] = { collectedAt: "2024-01-01T00:00:00.000Z" };
    const result = await mergeCollection(id, parks);
    expect(Object.keys(result.parks)).toEqual(["zion"]);
  });

  it("is a no-op for an empty set", async () => {
    const { id } = await newUser();
    expect(await mergeCollection(id, {})).toEqual({ version: 1, parks: {} });
  });

  it("refuses (null) without an allowance, and the allowance works once, in its own session", async () => {
    const { id } = await createTestUser();
    const zion = { zion: { collectedAt: "2024-01-01T00:00:00.000Z" } };
    const first = await addSession(id);
    expect(await mergeSignupCollection(id, first, zion)).toBeNull();
    await grantSignupMerge(id);
    await grantSignupMerge(id); // idempotent
    expect(await mergeSignupCollection(id, first, zion)).toBeNull(); // not bound to a session yet
    await bindSignupMerge(id, first);
    const second = await addSession(id);
    await bindSignupMerge(id, second); // already bound: stays with the first
    expect(await mergeSignupCollection(id, second, zion)).toBeNull();
    expect(await mergeSignupCollection(id, first, {})).toEqual({ version: 1, parks: {} });
    expect(await mergeSignupCollection(id, first, zion)).toBeNull();
    expect(await getCollection(id)).toEqual({ version: 1, parks: {} });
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
