import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDb } from "@/test/db";
import {
  bindSignupMerge,
  getAccountCollection,
  getCollection,
  grantSignupMerge,
  mergeSignupCollection,
  removePark,
  setCollected,
  setWishlisted,
} from "./collection-repo";
import { testDb } from "@/test/db";
import { collectedPark, session, wishlistedPark } from "./db/schema";
import { findShared, getShare, lookUpShared, resetShare, setShareEnabled, setShareShow, startSharing } from "./share-repo";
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
    await removePark(id, "zion", 0);
    expect((await getCollection(id)).parks).toEqual({});
  });
});

describe("wishlist", () => {
  const T = "2026-01-01T00:00:00.000Z";

  it("lists wishlisted parks for the account only, never through getCollection", async () => {
    const { id } = await createTestUser();
    await setWishlisted(id, "zion", new Date(T));
    expect((await getAccountCollection(id)).wishlist).toEqual({ zion: { addedAt: T } });
    expect(await getCollection(id)).toEqual({ version: 1, parks: {} });
  });

  it("a shared collection never contains the wishlist", async () => {
    const { id } = await createTestUser();
    await setWishlisted(id, "zion", new Date());
    const { code } = await getShare(id);
    expect(JSON.stringify(await findShared(code))).not.toMatch(/wishlist|zion/);
  });

  it("collecting removes the entry and un-collecting doesn't restore it", async () => {
    const { id } = await createTestUser();
    await setWishlisted(id, "zion", new Date());
    await setCollected(id, "zion", new Date());
    await removePark(id, "zion", 0);
    expect(await getAccountCollection(id)).toEqual({ version: 1, parks: {} });
  });

  it("ignores a wishlist add for a collected park", async () => {
    const { id } = await createTestUser();
    await setCollected(id, "zion", new Date());
    await setWishlisted(id, "zion", new Date());
    await removePark(id, "zion", 0);
    expect((await getAccountCollection(id)).wishlist).toBeUndefined();
  });

  it("keeps the first date when added twice, and removes with null", async () => {
    const { id } = await createTestUser();
    await setWishlisted(id, "zion", new Date(T));
    await setWishlisted(id, "zion", new Date("2026-06-01T00:00:00.000Z"));
    expect((await getAccountCollection(id)).wishlist).toEqual({ zion: { addedAt: T } });
    await setWishlisted(id, "zion", null);
    expect((await getAccountCollection(id)).wishlist).toBeUndefined();
  });

  it("belongs to one person", async () => {
    const a = await createTestUser();
    const b = await createTestUser();
    await setWishlisted(a.id, "zion", new Date(T));
    await setCollected(b.id, "zion", new Date());
    await setWishlisted(b.id, "zion", null);
    expect((await getAccountCollection(a.id)).wishlist).toEqual({ zion: { addedAt: T } });
    expect((await getAccountCollection(b.id)).wishlist).toBeUndefined();
  });

  it("skips a stored row whose park is collected or unknown", async () => {
    const { id } = await createTestUser();
    await testDb().insert(collectedPark).values({ userId: id, parkSlug: "zion", collectedAt: new Date() });
    await testDb().insert(wishlistedPark).values([
      { userId: id, parkSlug: "zion", addedAt: new Date() },
      { userId: id, parkSlug: "atlantis", addedAt: new Date() },
      { userId: id, parkSlug: "arches", addedAt: new Date(T) },
    ]);
    expect((await getAccountCollection(id)).wishlist).toEqual({ arches: { addedAt: T } });
  });

  it("un-collecting also clears a row left beside the collected park by two devices racing", async () => {
    const u = await newUser();
    await setCollected(u.id, "zion", new Date("2026-01-01"));
    // What a wishlist save that checked just before the collect landed leaves behind.
    await testDb().insert(wishlistedPark).values({ userId: u.id, parkSlug: "zion", addedAt: new Date("2026-01-01") });
    await removePark(u.id, "zion", 0);
    expect(await getAccountCollection(u.id)).toEqual({ version: 1, parks: {} });
  });

  it("the signup merge clears entries for the parks it adds and returns the rest", async () => {
    const { id } = await newUser();
    await setWishlisted(id, "zion", new Date(T));
    await setWishlisted(id, "arches", new Date(T));
    const merged = await mergeCollection(id, { zion: { collectedAt: T } });
    expect(merged).toEqual({ version: 1, parks: { zion: { collectedAt: T } }, wishlist: { arches: { addedAt: T } } });
    await removePark(id, "zion", 0);
    expect((await getAccountCollection(id)).wishlist).toEqual({ arches: { addedAt: T } });
  });
});

const ALL_SHOWN = { name: true, map: true, milestones: true, visits: false };

describe("share", () => {
  it("starts unused: a stable code that opens nothing until it is used", async () => {
    const { id } = await createTestUser();
    const a = await getShare(id);
    expect(a.code).toMatch(/^[A-Za-z0-9_-]{10}$/);
    expect(a).toEqual({ code: a.code, state: "new", show: ALL_SHOWN });
    expect(await getShare(id)).toEqual(a);
    expect(await findShared(a.code)).toBeNull();
  });

  it("first use turns it on, but never overrides turning it off", async () => {
    const { id } = await createTestUser();
    const { code } = await getShare(id);
    expect((await startSharing(id)).state).toBe("on");
    expect(await findShared(code)).not.toBeNull();
    expect((await setShareEnabled(id, false)).state).toBe("off");
    expect((await startSharing(id)).state).toBe("off");
    expect(await findShared(code)).toBeNull();
    expect((await setShareEnabled(id, true)).state).toBe("on");
    expect(await findShared(code)).not.toBeNull();
  });

  it("turning off a link that was never used counts as off", async () => {
    const { id } = await createTestUser();
    expect((await setShareEnabled(id, false)).state).toBe("off");
  });

  it("reset breaks the old link and keeps the state and choices", async () => {
    const { id } = await createTestUser();
    const { code } = await startSharing(id);
    await setShareShow(id, { map: false });
    const next = await resetShare(id);
    expect(next.code).not.toBe(code);
    expect(next).toMatchObject({ state: "on", show: { name: true, map: false, milestones: true } });
    expect(await findShared(code)).toBeNull();
    expect(await findShared(next.code)).not.toBeNull();
    await setShareEnabled(id, false);
    expect((await resetShare(id)).state).toBe("off");
  });

  it("saves each choice on its own", async () => {
    const { id } = await createTestUser();
    expect((await setShareShow(id, { name: false })).show).toEqual({ ...ALL_SHOWN, name: false });
    expect((await setShareShow(id, { milestones: false })).show).toEqual({ name: false, map: true, milestones: false, visits: false });
    expect((await getShare(id)).state).toBe("new");
  });

  it("rejects malformed codes", async () => {
    expect(await findShared("\u0000")).toBeNull();
    expect(await findShared("a".repeat(200))).toBeNull();
    expect(await findShared("unknowncode")).toBeNull();
    for (const code of ["%E0%A4%A", "%00", "x".repeat(200)]) expect(await lookUpShared(code)).toBeNull();
    const { code } = await startSharing((await createTestUser()).id);
    expect(await lookUpShared(code)).not.toBeNull();
  });

  it("gives a recipient the name, the parks in order and what to show, and nothing else", async () => {
    const { id } = await createTestUser({ name: "Rae Ranger", email: "rae@example.test" });
    await setCollected(id, "zion", new Date("2019-07-04T09:41:07.123Z"));
    await setCollected(id, "arches", new Date("2024-01-01T00:00:00.000Z"));
    await setCollected(id, "acadia", new Date("2024-01-01T00:00:00.000Z"));
    await setWishlisted(id, "yosemite", new Date());
    const { code } = await startSharing(id);
    const shared = await findShared(code);
    expect(shared).toEqual({
      name: "Rae Ranger",
      parks: ["zion", "acadia", "arches"],
      show: { map: true, milestones: true },
      visits: [],
    });
    expect(JSON.stringify(shared)).not.toMatch(/2019|2024|rae@example|yosemite/);
  });

  it("withholds a hidden name", async () => {
    const { id } = await createTestUser({ name: "Rae Ranger" });
    const { code } = await startSharing(id);
    await setShareShow(id, { name: false, map: false });
    expect(await findShared(code)).toEqual({ name: null, parks: [], show: { map: false, milestones: true }, visits: [] });
  });
});

describe("setDisplayName", () => {
  it("changes the name shown on a shared page", async () => {
    const { id } = await createTestUser({ name: "Old" });
    const { code } = await startSharing(id);
    await setDisplayName(id, "New Name");
    expect((await findShared(code))?.name).toBe("New Name");
  });
});
