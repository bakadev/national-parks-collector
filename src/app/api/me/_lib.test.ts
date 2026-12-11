// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock("@/server/auth", () => session);

import { requireUser } from "./_lib";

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
