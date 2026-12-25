import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createTestUser, resetDb, testDb } from "@/test/db";
import { session, signupMerge } from "@/server/db/schema";
import { getAuth } from "@/server/auth";
import { GET as getCollection } from "./collection/route";
import { DELETE as deletePark, PUT as putPark } from "./collection/[slug]/route";
import { DELETE as deleteWish, PUT as putWish } from "./wishlist/[slug]/route";
import { POST as merge } from "./collection/merge/route";
import { GET as getShare, PATCH as patchShare } from "./share/route";
import { POST as resetShare } from "./share/reset/route";
import { GET as getShareImage } from "./share/image/route";
import { shareCard } from "@/server/share-picture";
import { PATCH as patchProfile } from "./profile/route";

vi.mock("@/server/share-picture", async (original) => ({
  ...(await original<typeof import("@/server/share-picture")>()),
  shareCard: vi.fn(async () => Buffer.from("jpeg")),
}));

type TestHelpers = {
  getAuthHeaders(opts: { userId: string }): Promise<Headers>;
  createUser(overrides: { email: string; name: string }): { id: string };
  saveUser(user: { id: string }): Promise<{ id: string }>;
};

const helpers = async () => ((await getAuth().$context) as unknown as { test: TestHelpers }).test;

/** Headers for an existing account (inserted directly, so Better Auth's create hooks never ran). */
async function signedIn(): Promise<Headers> {
  const { id } = await createTestUser({ name: "Rae Ranger" });
  return (await helpers()).getAuthHeaders({ userId: id });
}

/** A brand-new account created through Better Auth, so its signup hooks ran. */
async function signedUp(): Promise<{ id: string; headers: Headers }> {
  const test = await helpers();
  const { id } = await test.saveUser(test.createUser({ email: `new-${Date.now()}@example.test`, name: "Rae Ranger" }));
  return { id, headers: await test.getAuthHeaders({ userId: id }) };
}

function req(method: string, body?: unknown, headers?: Headers, raw?: string): Request {
  const h = new Headers(headers);
  if (body !== undefined || raw !== undefined) h.set("content-type", "application/json");
  return new Request("http://localhost/api/me/x", {
    method,
    headers: h,
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
}

const slugParams = (slug: string) => ({ params: Promise.resolve({ slug }) });

describe("/api/me without a session", () => {
  beforeEach(resetDb);

  it.each([
    ["GET collection", () => getCollection(req("GET"))],
    ["PUT park", () => putPark(req("PUT", {}), slugParams("yosemite"))],
    ["DELETE park", () => deletePark(req("DELETE"), slugParams("yosemite"))],
    ["PUT wishlist", () => putWish(req("PUT", {}), slugParams("yosemite"))],
    ["DELETE wishlist", () => deleteWish(req("DELETE"), slugParams("yosemite"))],
    ["POST merge", () => merge(req("POST", { parks: {} }))],
    ["GET share", () => getShare(req("GET"))],
    ["PATCH share", () => patchShare(req("PATCH", { enabled: true }))],
    ["POST share reset", () => resetShare(req("POST"))],
    ["PATCH profile", () => patchProfile(req("PATCH", { name: "X" }))],
    ["GET share image", () => getShareImage(req("GET"))],
  ])("%s answers 401", async (_name, call) => {
    const res = await call();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "signed-out" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("/api/me cross-site writes", () => {
  beforeEach(resetDb);

  const foreign = (h: Headers) => {
    const out = new Headers(h);
    out.set("origin", "https://evil.example");
    return out;
  };

  it("every mutating route answers 403 to a signed-in request from another origin, and changes nothing", async () => {
    const h = await signedIn();
    const f = foreign(h);
    const calls: Array<[string, () => Promise<Response>]> = [
      ["PUT park", () => putPark(req("PUT", {}, f), slugParams("yosemite"))],
      ["DELETE park", () => deletePark(req("DELETE", undefined, f), slugParams("yosemite"))],
      ["PUT wishlist", () => putWish(req("PUT", {}, f), slugParams("yosemite"))],
      ["DELETE wishlist", () => deleteWish(req("DELETE", undefined, f), slugParams("yosemite"))],
      ["POST merge", () => merge(req("POST", { parks: { zion: { collectedAt: "2024-01-01T00:00:00.000Z" } } }, f))],
      ["PATCH share", () => patchShare(req("PATCH", { enabled: false }, f))],
      ["POST share reset", () => resetShare(req("POST", undefined, f))],
      ["PATCH profile", () => patchProfile(req("PATCH", { name: "Mallory" }, f))],
    ];
    for (const [name, call] of calls) {
      const res = await call();
      expect([name, res.status]).toEqual([name, 403]);
    }
    expect(await (await getCollection(req("GET", undefined, h))).json()).toEqual({ version: 1, parks: {} });
  });

  it("a write from the app's own origin still works", async () => {
    const h = new Headers(await signedIn());
    h.set("origin", new URL(process.env.BETTER_AUTH_URL!).origin);
    expect((await putPark(req("PUT", {}, h), slugParams("zion"))).status).toBe(204);
  });
});

describe("/api/me collection", () => {
  beforeEach(resetDb);

  it("collects, lists and removes a park", async () => {
    const h = await signedIn();
    const put = await putPark(req("PUT", { collectedAt: "2024-05-01T00:00:00.000Z" }, h), slugParams("yosemite"));
    expect(put.status).toBe(204);
    expect(await put.text()).toBe("");

    const list = await getCollection(req("GET", undefined, h));
    expect(list.status).toBe(200);
    expect(list.headers.get("cache-control")).toBe("no-store");
    expect(await list.json()).toEqual({
      version: 1,
      parks: { yosemite: { collectedAt: "2024-05-01T00:00:00.000Z" } },
    });

    const del = await deletePark(req("DELETE", undefined, h), slugParams("yosemite"));
    expect(del.status).toBe(204);
    expect((await (await getCollection(req("GET", undefined, h))).json()).parks).toEqual({});
  });

  it("dates a park now when collectedAt is missing or odd in a valid body", async () => {
    const h = await signedIn();
    expect((await putPark(req("PUT", {}, h), slugParams("zion"))).status).toBe(204);
    expect((await putPark(req("PUT", { collectedAt: "garbage" }, h), slugParams("arches"))).status).toBe(204);
    const parks = (await (await getCollection(req("GET", undefined, h))).json()).parks;
    expect(Object.keys(parks).sort()).toEqual(["arches", "zion"]);
  });

  it.each([
    ["missing", undefined, undefined],
    ["not JSON", undefined, "{nope"],
    ["an array", [], undefined],
    ["null", null, undefined],
    ["a string", "2024-05-01", undefined],
  ])("rejects a PUT body that is %s with 400", async (_n, body, raw) => {
    const h = await signedIn();
    const res = await putPark(req("PUT", body, h, raw), slugParams("zion"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid" });
    expect((await (await getCollection(req("GET", undefined, h))).json()).parks).toEqual({});
  });

  it("answers 404 for an unknown slug", async () => {
    const h = await signedIn();
    const res = await putPark(req("PUT", { collectedAt: "2024-05-01T00:00:00.000Z" }, h), slugParams("atlantis"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not-found" });
    expect((await deletePark(req("DELETE", undefined, h), slugParams("atlantis"))).status).toBe(404);
  });

  it("merges a guest collection into a new account", async () => {
    const { headers: h } = await signedUp();
    const res = await merge(
      req("POST", { parks: { zion: { collectedAt: "2023-01-02T00:00:00.000Z" } } }, h),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      version: 1,
      parks: { zion: { collectedAt: "2023-01-02T00:00:00.000Z" } },
    });
  });

  it("rejects a merge with more than 200 keys", async () => {
    const h = await signedIn();
    const parks = Object.fromEntries(
      Array.from({ length: 201 }, (_, i) => [`p${i}`, { collectedAt: "2023-01-02T00:00:00.000Z" }]),
    );
    const res = await merge(req("POST", { parks }, h));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid" });
  });

  it.each([
    ["not JSON", undefined, "{nope"],
    ["no parks", {}, undefined],
    ["array parks", { parks: [] }, undefined],
    ["non-object value", { parks: { zion: "yesterday" } }, undefined],
    ["null value", { parks: { zion: null } }, undefined],
  ])("rejects a merge body that is %s with 400", async (_n, body, raw) => {
    const h = await signedIn();
    const res = await merge(req("POST", body, h, raw));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid" });
  });
});

describe("/api/me wishlist", () => {
  beforeEach(resetDb);

  it("adds, lists and removes a park", async () => {
    const h = await signedIn();
    const put = await putWish(req("PUT", { addedAt: "2024-05-01T00:00:00.000Z" }, h), slugParams("zion"));
    expect(put.status).toBe(204);
    expect(await (await getCollection(req("GET", undefined, h))).json()).toEqual({
      version: 1,
      parks: {},
      wishlist: { zion: { addedAt: "2024-05-01T00:00:00.000Z" } },
    });
    expect((await deleteWish(req("DELETE", undefined, h), slugParams("zion"))).status).toBe(204);
    expect(await (await getCollection(req("GET", undefined, h))).json()).toEqual({ version: 1, parks: {} });
  });

  it("answers 404 for an unknown slug and 400 for a bad body", async () => {
    const h = await signedIn();
    expect((await putWish(req("PUT", {}, h), slugParams("atlantis"))).status).toBe(404);
    expect((await deleteWish(req("DELETE", undefined, h), slugParams("atlantis"))).status).toBe(404);
    expect((await putWish(req("PUT", [], h), slugParams("zion"))).status).toBe(400);
    expect((await putWish(req("PUT", undefined, h, "{nope"), slugParams("zion"))).status).toBe(400);
    expect(await (await getCollection(req("GET", undefined, h))).json()).toEqual({ version: 1, parks: {} });
  });
});

describe("/api/me merge only on signup", () => {
  beforeEach(resetDb);

  const ZION = { zion: { collectedAt: "2023-01-02T00:00:00.000Z" } };
  const ARCHES = { arches: { collectedAt: "2022-05-05T00:00:00.000Z" } };
  const parksOf = async (h: Headers) => (await (await getCollection(req("GET", undefined, h))).json()).parks;
  const allowances = async (id: string) =>
    testDb().select().from(signupMerge).where(eq(signupMerge.userId, id));

  it("a new account merges once; a second merge answers 409 and changes nothing", async () => {
    const { id, headers: h } = await signedUp();
    expect(await allowances(id)).toHaveLength(1);
    const first = await merge(req("POST", { parks: ZION }, h));
    expect(first.status).toBe(200);
    expect((await first.json()).parks).toEqual(ZION);
    expect(await allowances(id)).toHaveLength(0);

    const second = await merge(req("POST", { parks: ARCHES }, h));
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: "existing_account" });
    expect(second.headers.get("cache-control")).toBe("no-store");
    expect(await parksOf(h)).toEqual(ZION);
  });

  it("an existing account without an allowance answers 409 and keeps its parks", async () => {
    const h = await signedIn();
    expect((await putPark(req("PUT", ARCHES.arches, h), slugParams("arches"))).status).toBe(204);
    const res = await merge(req("POST", { parks: { ...ZION, arches: { collectedAt: "2001-01-01T00:00:00.000Z" } } }, h));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "existing_account" });
    expect(await parksOf(h)).toEqual(ARCHES);
  });

  it("only the signup session may merge: a later sign-in answers 409 even within 24 hours", async () => {
    const { id, headers: signup } = await signedUp();
    const later = await (await helpers()).getAuthHeaders({ userId: id });
    const res = await merge(req("POST", { parks: ZION }, later));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "existing_account" });
    expect(await parksOf(later)).toEqual({});
    expect((await merge(req("POST", { parks: ZION }, signup))).status).toBe(200);
  });

  it("the allowance goes when its signup session ends", async () => {
    const { id } = await signedUp();
    expect(await allowances(id)).toHaveLength(1);
    await testDb().delete(session).where(eq(session.userId, id));
    expect(await allowances(id)).toHaveLength(0);
  });

  it("an allowance older than 24 hours answers 409", async () => {
    const { id, headers: h } = await signedUp();
    await testDb()
      .update(signupMerge)
      .set({ createdAt: sql`now() - interval '24 hours 1 minute'` })
      .where(eq(signupMerge.userId, id));
    const res = await merge(req("POST", { parks: ZION }, h));
    expect(res.status).toBe(409);
    expect(await parksOf(h)).toEqual({});
  });

  it("an invalid body is refused before the allowance is used", async () => {
    const { id, headers: h } = await signedUp();
    expect((await merge(req("POST", { parks: [] }, h))).status).toBe(400);
    expect(await allowances(id)).toHaveLength(1);
  });

  it("a merge that fails keeps the allowance, so a retry still works", async () => {
    const { id, headers: h } = await signedUp();
    const db = testDb();
    await db.execute(sql`create or replace function npc_fail_insert() returns trigger language plpgsql as
      $$ begin raise exception 'forced failure'; end $$`);
    await db.execute(sql`create trigger npc_fail_insert before insert on collected_park
      for each row execute function npc_fail_insert()`);
    try {
      await expect(merge(req("POST", { parks: ZION }, h))).rejects.toThrow();
    } finally {
      await db.execute(sql`drop trigger if exists npc_fail_insert on collected_park`);
      await db.execute(sql`drop function if exists npc_fail_insert()`);
    }
    expect(await allowances(id)).toHaveLength(1);
    const retry = await merge(req("POST", { parks: ZION }, h));
    expect(retry.status).toBe(200);
    expect(await parksOf(h)).toEqual(ZION);
  });
});

describe("/api/me share", () => {
  beforeEach(resetDb);

  const patch = async (h: Headers, body: unknown) => (await patchShare(req("PATCH", body, h))).json();

  it("creates, uses, toggles and resets the link", async () => {
    const h = await signedIn();
    const show = { name: true, map: true, milestones: true, visits: false };
    const first = await (await getShare(req("GET", undefined, h))).json();
    expect(first).toEqual({ code: expect.stringMatching(/^[A-Za-z0-9_-]{10}$/), state: "new", show });

    expect(await patch(h, { use: true })).toEqual({ code: first.code, state: "on", show });

    const off = await patchShare(req("PATCH", { enabled: false }, h));
    expect(off.status).toBe(200);
    expect(off.headers.get("cache-control")).toBe("no-store");
    expect(await off.json()).toEqual({ code: first.code, state: "off", show });

    expect((await patch(h, { use: true })).state).toBe("off");
    expect((await patch(h, { show: { name: false } })).show).toEqual({ ...show, name: false });
    // Showing visits is a choice about the page, not a way of turning the link on.
    const other = await signedIn();
    expect(await patch(other, { show: { visits: true } })).toMatchObject({ state: "new", show: { ...show, visits: true } });

    const reset = await (await resetShare(req("POST", undefined, h))).json();
    expect(reset.state).toBe("off");
    expect(reset.show.name).toBe(false);
    expect(reset.code).not.toBe(first.code);
  });

  it.each([
    ["enabled is a string", { enabled: "yes" }, undefined],
    ["it is empty", {}, undefined],
    ["it asks for two things", { enabled: true, use: true }, undefined],
    ["use is false", { use: false }, undefined],
    ["show is empty", { show: {} }, undefined],
    ["show names something else", { show: { wishlist: true } }, undefined],
    ["show isn't a boolean", { show: { name: "no" } }, undefined],
    ["it isn't JSON", undefined, "{nope"],
  ])("rejects a change with 400 when %s", async (_n, body, raw) => {
    const h = await signedIn();
    const res = await patchShare(req("PATCH", body, h, raw));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid" });
  });
});

describe("/api/me share image", () => {
  beforeEach(async () => {
    await resetDb();
    vi.mocked(shareCard).mockClear();
  });

  const image = (h: Headers, query: string) =>
    getShareImage(new Request(`http://localhost/api/me/share/image${query}`, { headers: h }));

  it("draws the owner's preview in every state without turning sharing on", async () => {
    const h = await signedIn();
    await putPark(req("PUT", { collectedAt: "2024-05-01T00:00:00.000Z" }, h), slugParams("zion"));
    await putPark(req("PUT", { collectedAt: "2020-05-01T00:00:00.000Z" }, h), slugParams("arches"));
    await putWish(req("PUT", {}, h), slugParams("yosemite"));
    await patchShare(req("PATCH", { show: { name: false } }, h));

    const res = await image(h, "?f=park-zion&s=green&size=tall&n=2&k=abc");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, max-age=300");
    expect(res.headers.get("content-disposition")).toBeNull();
    expect(vi.mocked(shareCard).mock.calls[0][0]).toEqual({
      parks: ["arches", "zion"],
      ordered: true,
      name: null,
      feature: { kind: "park", slug: "zion" },
      style: "green",
      size: "tall",
    });
    expect((await (await getShare(req("GET", undefined, h))).json()).state).toBe("new");
  });

  it("names a download after what it shows", async () => {
    const h = await signedIn();
    await putPark(req("PUT", {}, h), slugParams("zion"));
    const file = async (q: string) => (await image(h, q)).headers.get("content-disposition");
    expect(await file("?f=park-zion&size=square&n=1&download=1")).toBe('attachment; filename="zion-national-parks.jpg"');
    expect(await file("?size=square&n=1&download=1")).toBe('attachment; filename="my-national-parks.jpg"');
  });

  it("waits for the parks the browser has to be saved", async () => {
    const h = await signedIn();
    await putPark(req("PUT", {}, h), slugParams("zion"));
    expect((await image(h, "?n=2")).status).toBe(409);
    expect((await image(h, "?n=1")).status).toBe(200);
    expect((await image(h, "")).status).toBe(200);
    expect((await image(await signedIn(), "?n=0")).status).toBe(404);
  });
});

describe("/api/me profile", () => {
  beforeEach(resetDb);

  it("renames, trimming the name", async () => {
    const h = await signedIn();
    const res = await patchProfile(req("PATCH", { name: "  Ranger Rae  " }, h));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ name: "Ranger Rae" });
  });

  it.each([
    ["blank", { name: "   " }, undefined],
    ["not a string", { name: 5 }, undefined],
    ["not JSON", undefined, "{nope"],
  ])("rejects a %s name with 400", async (_n, body, raw) => {
    const h = await signedIn();
    const res = await patchProfile(req("PATCH", body, h, raw));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid" });
  });
});
