import { inspect } from "node:util";
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getAuth } from "@/server/auth";
import { getCollection as collectionForSharing, setCollected } from "@/server/collection-repo";
import { shareLink, user, visit } from "@/server/db/schema";
import { findShared, setShareShow, startSharing } from "@/server/share-repo";
import { addVisit, updateVisit } from "@/server/visit-repo";
import type { Visit } from "@/lib/visits";
import { createTestUser, resetDb, testDb } from "@/test/db";
import { GET as getCollection } from "../collection/route";
import { DELETE as deletePark, PUT as putPark } from "../collection/[slug]/route";
import { GET, POST } from "./route";
import { DELETE, PUT } from "./[id]/route";

type Helpers = { getAuthHeaders(opts: { userId: string }): Promise<Headers> };

/** An account with Zion collected. */
async function ranger() {
  const { id } = await createTestUser({ name: "Rae Ranger" });
  await setCollected(id, "zion", new Date("2024-01-01T00:00:00.000Z"));
  const { test } = (await getAuth().$context) as unknown as { test: Helpers };
  return { id, headers: await test.getAuthHeaders({ userId: id }) };
}

function req(method: string, headers?: Headers, body?: unknown, query = ""): Request {
  const h = new Headers(headers);
  if (body !== undefined) h.set("content-type", "application/json");
  return new Request(`http://localhost/api/me/x${query}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
}
const withId = (id: string) => ({ params: Promise.resolve({ id }) });
const withSlug = (slug: string) => ({ params: Promise.resolve({ slug }) });

const list = async (h: Headers): Promise<Record<string, Visit[]>> => (await (await GET(req("GET", h))).json()).visits;
const add = (h: Headers, body: object) => POST(req("POST", h, { park: "zion", ...body }));
const remove = (h: Headers, query = "") => deletePark(req("DELETE", h, undefined, query), withSlug("zion"));

beforeEach(resetDb);

describe("/api/me/visits", () => {
  it("adds, lists, edits and deletes a visit, and never lets it be cached", async () => {
    const { headers: h } = await ranger();
    const added = await add(h, { year: 2022, month: 10, day: 14, note: " Gold cottonwoods\nall the way " });
    expect(added.status).toBe(201);
    expect(added.headers.get("cache-control")).toBe("no-store");
    const saved: Visit = await added.json();
    expect(saved).toEqual({ id: saved.id, year: 2022, month: 10, day: 14, note: "Gold cottonwoods\nall the way", public: false });
    expect(await list(h)).toEqual({ zion: [saved] });

    const edited = await PUT(req("PUT", h, { year: 2021 }), withId(saved.id));
    expect(edited.status).toBe(200);
    expect(await edited.json()).toEqual({ id: saved.id, year: 2021, month: null, day: null, note: "", public: false });

    expect((await DELETE(req("DELETE", h), withId(saved.id))).status).toBe(204);
    expect((await DELETE(req("DELETE", h), withId(saved.id))).status).toBe(204);
    expect(await list(h)).toEqual({});
  });

  it("a failed save says nothing of the note or date, since errors are logged", async () => {
    const { id } = await ranger();
    // Postgres refuses a zero byte; the API never lets one through.
    const bad = { year: 1987, month: null, day: null, note: "SECRET\u0000", public: false };
    const saved = await addVisit(id, "zion", { ...bad, note: "" });
    if (typeof saved === "string") throw new Error(saved);
    for (const save of [() => addVisit(id, "zion", bad), () => updateVisit(id, saved.id, bad)]) {
      const error: Error = await save().then(() => expect.unreachable(), (e) => e);
      expect(error.message).toMatch(/^Couldn’t save a visit/);
      expect(inspect(error, { depth: 9 })).not.toMatch(/SECRET|1987/);
    }
  });

  it("lists visits newest first", async () => {
    const { headers: h } = await ranger();
    for (const year of [2014, 2022, 2019]) await add(h, { year });
    expect((await list(h)).zion.map((v) => v.year)).toEqual([2022, 2019, 2014]);
  });

  it("refuses anything that isn't a visit to a real park", async () => {
    const { headers: h } = await ranger();
    for (const body of [{}, { year: 1899 }, { year: 9999 }, { year: 2022, park: "nowhere" }, { year: 2022, note: "a".repeat(501) }]) {
      const res = await add(h, body);
      expect([body, res.status]).toEqual([body, 400]);
    }
    expect((await POST(new Request("http://localhost/x", { method: "POST", headers: h, body: "{" }))).status).toBe(400);
    const saved: Visit = await (await add(h, { year: 2022 })).json();
    expect((await PUT(req("PUT", h, { year: 1899 }), withId(saved.id))).status).toBe(400);
  });

  it("only takes visits to a collected park", async () => {
    const { headers: h } = await ranger();
    const res = await POST(req("POST", h, { park: "acadia", year: 2022 }));
    expect([res.status, await res.json()]).toEqual([409, { error: "not-collected" }]);
  });

  it("stops at 200 a park, even with two saves at once", async () => {
    const { id, headers: h } = await ranger();
    await testDb()
      .insert(visit)
      .values(Array.from({ length: 199 }, (_, i) => ({ id: `v${i}`, userId: id, parkSlug: "zion", year: 2020 })));
    const both = await Promise.all([addVisit(id, "zion", blank(2021)), addVisit(id, "zion", blank(2022))]);
    expect(both.filter((r) => r === "full")).toHaveLength(1);
    expect((await list(h)).zion).toHaveLength(200);
    const res = await add(h, { year: 2022 });
    expect([res.status, await res.json()]).toEqual([409, { error: "full" }]);
  });

  it("keeps each person's visits to themselves", async () => {
    const mine = await ranger();
    const other = await ranger();
    const saved: Visit = await (await add(mine.headers, { year: 2022, note: "Mine" })).json();
    expect(await list(other.headers)).toEqual({});
    expect((await PUT(req("PUT", other.headers, { year: 2000 }), withId(saved.id))).status).toBe(404);
    expect((await DELETE(req("DELETE", other.headers), withId(saved.id))).status).toBe(204);
    expect(await list(mine.headers)).toEqual({ zion: [saved] });
  });

  it("needs a session, and refuses writes from another site", async () => {
    const { headers: h } = await ranger();
    const calls = (headers?: Headers) => [
      POST(req("POST", headers, { park: "zion", year: 2022 })),
      PUT(req("PUT", headers, { year: 2022 }), withId("x")),
      DELETE(req("DELETE", headers), withId("x")),
    ];
    for (const res of await Promise.all([GET(req("GET")), ...calls()])) expect(res.status).toBe(401);
    const foreign = new Headers(h);
    foreign.set("origin", "https://evil.example");
    for (const res of await Promise.all(calls(foreign))) expect(res.status).toBe(403);
    expect(await list(h)).toEqual({});
  });

  it("keeps a note private when an older copy of it is saved", async () => {
    const { headers: h } = await ranger();
    const put = async (id: string, body: object): Promise<Visit> => (await PUT(req("PUT", h, body), withId(id))).json();
    const note = { year: 2022, note: "Gold" };

    const kept: Visit = await (await add(h, { ...note, public: true })).json();
    expect(kept.public).toBe(true);
    expect(await put(kept.id, { ...note, year: 2021, public: "keep" })).toMatchObject({ year: 2021, public: true });

    expect((await put(kept.id, { ...note, public: false })).public).toBe(false);
    expect((await put(kept.id, { ...note, year: 2020, public: "keep" })).public).toBe(false);
    expect((await put(kept.id, { ...note, public: true })).public).toBe(true);
  });

  it("makes a cleared note private, so the next one starts private", async () => {
    const { headers: h } = await ranger();
    const { id }: Visit = await (await add(h, { year: 2022, note: "Gold", public: true })).json();
    await PUT(req("PUT", h, { year: 2022, note: "", public: "keep" }), withId(id));
    const again: Visit = await (await PUT(req("PUT", h, { year: 2022, note: "New", public: "keep" }), withId(id))).json();
    expect(again.public).toBe(false);
  });

  it("has nothing to keep in a new visit", async () => {
    const { headers: h } = await ranger();
    expect((await (await add(h, { year: 2022, note: "Gold", public: "keep" })).json()).public).toBe(false);
  });

  it("says whether the shared page shows visits, without making a link", async () => {
    const { id, headers: h } = await ranger();
    const shown = async () => (await (await GET(req("GET", h))).json()).shown;
    expect(await shown()).toBe(false);
    expect(await testDb().select().from(shareLink)).toEqual([]);
    await setShareShow(id, { visits: true });
    expect(await shown()).toBe(true);
  });

  it("goes with the account", async () => {
    const { id } = await ranger();
    await addVisit(id, "zion", blank(2022));
    await testDb().delete(user).where(eq(user.id, id));
    expect(await testDb().select().from(visit)).toEqual([]);
  });
});

const blank = (year: number) => ({ year, month: null, day: null, note: "", public: false });

describe("removing a park with visits", () => {
  it("refuses, deleting nothing, unless the person was told about every visit", async () => {
    const { headers: h } = await ranger();
    await add(h, { year: 2019 });
    await add(h, { year: 2022 });
    for (const query of ["", "?visits=1", "?visits=abc", "?visits=-1", "?visits=1e9"]) {
      const res = await remove(h, query);
      expect([query, res.status, await res.json()]).toEqual([query, 409, { error: "has-visits", visits: 2 }]);
    }
    expect((await list(h)).zion).toHaveLength(2);

    expect((await remove(h, "?visits=2")).status).toBe(204);
    expect(await list(h)).toEqual({});
    expect((await putPark(req("PUT", h, {}), withSlug("zion"))).status).toBe(204);
    expect(await list(h)).toEqual({});
  });

  it("removes a park without visits as before", async () => {
    const { headers: h } = await ranger();
    expect((await remove(h)).status).toBe(204);
  });
});

describe("what a recipient gets", () => {
  it("has nothing of a visit until its owner chooses, and never an exact day, a private note or an id", async () => {
    const { id, headers: h } = await ranger();
    const plant = async (body: object): Promise<Visit> => (await add(h, body)).json();
    const secret = await plant({ year: 1991, month: 3, day: 17, note: "PRIVATE-NOTE-7Q" });
    const note = { year: 1987, month: 6, day: 5, note: "PUBLIC-NOTE-3K" };
    const chosen = await plant(note);
    const { code } = await startSharing(id);
    const read = async () => {
      const seen = JSON.stringify(await findShared(code));
      for (const never of ["PRIVATE-NOTE-7Q", "June 5", "March", "1991", '"day"', '"public"', secret.id, chosen.id]) {
        expect(seen).not.toContain(never);
      }
      return seen;
    };

    expect((await findShared(code))?.visits).toEqual([]);

    await PUT(req("PUT", h, { ...note, public: true }), withId(chosen.id));
    const noteOnly = await read();
    expect(noteOnly).toContain("PUBLIC-NOTE-3K");
    expect(noteOnly).not.toMatch(/1987|June/);

    await setShareShow(id, { visits: true });
    const both = await read();
    expect(both).toContain("2 visits, first in 1987");
    expect(both).toContain("June 1987");

    // The collection itself, which pictures and the browser's saved copy are made from, never has any of it.
    const collection = JSON.stringify([await (await getCollection(req("GET", h))).json(), await collectionForSharing(id)]);
    expect(collection).toContain("zion");
    expect(collection).not.toMatch(/NOTE|1987|1991/);
  });
});
