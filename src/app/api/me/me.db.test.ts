import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDb } from "@/test/db";
import { getAuth } from "@/server/auth";
import { GET as getCollection } from "./collection/route";
import { DELETE as deletePark, PUT as putPark } from "./collection/[slug]/route";
import { POST as merge } from "./collection/merge/route";
import { GET as getShare, PATCH as patchShare } from "./share/route";
import { POST as resetShare } from "./share/reset/route";
import { PATCH as patchProfile } from "./profile/route";

type TestHelpers = { getAuthHeaders(opts: { userId: string }): Promise<Headers> };

async function signedIn(): Promise<Headers> {
  const { id } = await createTestUser({ name: "Rae Ranger" });
  const ctx = (await getAuth().$context) as unknown as { test: TestHelpers };
  return ctx.test.getAuthHeaders({ userId: id });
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
    ["POST merge", () => merge(req("POST", { parks: {} }))],
    ["GET share", () => getShare(req("GET"))],
    ["PATCH share", () => patchShare(req("PATCH", { enabled: true }))],
    ["POST share reset", () => resetShare(req("POST"))],
    ["PATCH profile", () => patchProfile(req("PATCH", { name: "X" }))],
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
      ["POST merge", () => merge(req("POST", { parks: { zion: { collectedAt: "2024-01-01T00:00:00.000Z" } } }, f))],
      ["PATCH share", () => patchShare(req("PATCH", { enabled: false }, f))],
      ["POST share reset", () => resetShare(req("POST", undefined, f))],
      ["PATCH profile", () => patchProfile(req("PATCH", { name: "Mallory" }, f))],
    ];
    for (const [name, call] of calls) {
      const res = await call();
      expect([name, res.status]).toEqual([name, 403]);
    }
    expect((await (await getCollection(req("GET", undefined, h))).json()).parks).toEqual({});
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

  it("merges a guest collection", async () => {
    const h = await signedIn();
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

describe("/api/me share", () => {
  beforeEach(resetDb);

  it("creates, toggles and resets the link", async () => {
    const h = await signedIn();
    const first = await (await getShare(req("GET", undefined, h))).json();
    expect(first.enabled).toBe(true);
    expect(first.code).toMatch(/^[A-Za-z0-9_-]{10}$/);

    const off = await patchShare(req("PATCH", { enabled: false }, h));
    expect(off.status).toBe(200);
    expect(off.headers.get("cache-control")).toBe("no-store");
    expect(await off.json()).toEqual({ code: first.code, enabled: false });

    const reset = await (await resetShare(req("POST", undefined, h))).json();
    expect(reset.enabled).toBe(false);
    expect(reset.code).not.toBe(first.code);
  });

  it.each([
    ["a string", { enabled: "yes" }, undefined],
    ["missing", {}, undefined],
    ["not JSON", undefined, "{nope"],
  ])("rejects enabled that is %s with 400", async (_n, body, raw) => {
    const h = await signedIn();
    const res = await patchShare(req("PATCH", body, h, raw));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid" });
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
