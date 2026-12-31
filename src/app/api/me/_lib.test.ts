// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock("@/server/auth", () => session);

import { INVALID, readJson, requireUser } from "./_lib";

const ADA = { id: "u1", name: "Ada", email: "a@example.com", image: null };

function req(method: string, headers: Record<string, string> = {}): Request {
  return new Request("http://internal:3000/api/me/x", { method, headers });
}

describe("requireUser: cross-site requests", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "https://parks.example.com");
    session.getSessionUser.mockReset();
    session.getSessionUser.mockResolvedValue(ADA);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each(["PUT", "PATCH", "POST", "DELETE"])("refuses a %s from another origin with 403", async (method) => {
    const res = await requireUser(req(method, { origin: "https://evil.example" }));
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(403);
    expect(await (res as Response).json()).toEqual({ error: "forbidden" });
    expect((res as Response).headers.get("cache-control")).toBe("no-store");
    expect(session.getSessionUser).not.toHaveBeenCalled();
  });

  it("refuses an origin that differs only by scheme or port", async () => {
    expect(((await requireUser(req("PUT", { origin: "http://parks.example.com" }))) as Response).status).toBe(403);
    expect(((await requireUser(req("PUT", { origin: "https://parks.example.com:8443" }))) as Response).status).toBe(403);
  });

  it("refuses an opaque (null) origin", async () => {
    expect(((await requireUser(req("POST", { origin: "null" }))) as Response).status).toBe(403);
  });

  it("allows a mutation from the app's own origin", async () => {
    expect(await requireUser(req("PUT", { origin: "https://parks.example.com" }))).toEqual(ADA);
  });

  it("without Origin, refuses Sec-Fetch-Site: cross-site", async () => {
    const res = await requireUser(req("DELETE", { "sec-fetch-site": "cross-site" }));
    expect((res as Response).status).toBe(403);
  });

  it.each(["same-origin", "same-site", "none"])("without Origin, allows Sec-Fetch-Site: %s", async (site) => {
    expect(await requireUser(req("PATCH", { "sec-fetch-site": site }))).toEqual(ADA);
  });

  it("without Origin or Sec-Fetch-Site (non-browser clients), falls through to the session check", async () => {
    expect(await requireUser(req("POST"))).toEqual(ADA);
  });

  it("never refuses a GET, whatever its origin", async () => {
    expect(await requireUser(req("GET", { origin: "https://evil.example", "sec-fetch-site": "cross-site" }))).toEqual(ADA);
  });
});

describe("requireUser: request limit", () => {
  beforeEach(() => {
    session.getSessionUser.mockReset();
    session.getSessionUser.mockResolvedValue(ADA);
  });

  it("answers 429 to an address that asks too often, before looking anyone up, and leaves others alone", async () => {
    const ask = (address: string) => requireUser(req("GET", { "x-forwarded-for": address }));
    for (let i = 0; i < 300; i++) expect(await ask("198.51.100.1")).toEqual(ADA);
    session.getSessionUser.mockClear();
    const res = (await ask("198.51.100.1")) as Response;
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "too-many-requests" });
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(session.getSessionUser).not.toHaveBeenCalled();
    expect(await ask("203.0.113.7")).toEqual(ADA);
  });
});

describe("readJson", () => {
  const send = (body: BodyInit, headers: Record<string, string> = {}) =>
    new Request("http://internal:3000/api/me/x", { method: "PUT", body, headers, duplex: "half" } as RequestInit);

  it("reads JSON, and is INVALID for a missing or malformed body", async () => {
    expect(await readJson(send('{"name":"Zoë"}'))).toEqual({ name: "Zoë" });
    expect(await readJson(send("{nope"))).toBe(INVALID);
    expect(await readJson(req("PUT"))).toBe(INVALID);
  });

  it("takes a body of exactly the limit and refuses one byte more", async () => {
    expect(await readJson(send(JSON.stringify("x".repeat(98))), 100)).toBe("x".repeat(98));
    expect(await readJson(send(JSON.stringify("x".repeat(99))), 100)).toBe(INVALID);
  });

  it("has room for the largest real body: a signup with every park", async () => {
    const parks = Object.fromEntries(
      Array.from({ length: 200 }, (_, i) => [`black-canyon-of-the-gunnison-${i}`, { collectedAt: new Date(0).toISOString() }]),
    );
    expect(await readJson(send(JSON.stringify({ parks })))).toEqual({ parks });
  });

  it("stops reading an endless body instead of keeping it", async () => {
    let sent = 0;
    const cancel = vi.fn();
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 16_384;
        controller.enqueue(new Uint8Array(16_384).fill(32));
      },
      cancel,
    });
    expect(await readJson(send(endless))).toBe(INVALID);
    expect(cancel).toHaveBeenCalled();
    expect(sent).toBeLessThan(100_000);
  });
});
