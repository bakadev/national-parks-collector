import { afterEach, describe, expect, it, vi } from "vitest";
import { accountApi } from "./account-api";

const OLD = "2026-01-01T00:00:00.000Z";

function mockFetch(status: number, body?: unknown) {
  const fn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async () =>
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
      }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("accountApi", () => {
  it("load() GETs the collection with same-origin credentials and sanitizes it", async () => {
    const fetch = mockFetch(200, {
      version: 1,
      parks: { zion: { collectedAt: OLD }, "not-a-park": { collectedAt: OLD } },
    });
    await expect(accountApi.load()).resolves.toEqual({
      version: 1,
      parks: { zion: { collectedAt: OLD } },
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/me/collection",
      expect.objectContaining({ credentials: "same-origin" }),
    );
  });

  it("put() sends a JSON body to the encoded slug path", async () => {
    const fetch = mockFetch(204);
    await accountApi.put("a/b", OLD);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/me/collection/a%2Fb");
    expect(init).toMatchObject({
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
    });
    expect(JSON.parse(init?.body as string)).toEqual({ collectedAt: OLD });
  });

  it("remove() DELETEs the slug path", async () => {
    const fetch = mockFetch(204);
    await accountApi.remove("zion");
    expect(fetch.mock.calls[0][0]).toBe("/api/me/collection/zion");
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "DELETE" });
  });

  it("remove() names the visits that may go, and reads how many there are when refused", async () => {
    const fetch = mockFetch(409, { error: "has-visits", visits: 4 });
    await expect(accountApi.remove("zion", 3)).rejects.toMatchObject({ status: 409, code: "has-visits", visits: 4 });
    expect(fetch.mock.calls[0][0]).toBe("/api/me/collection/zion?visits=3");
  });

  it("merge() POSTs the parks and returns the sanitized result", async () => {
    const fetch = mockFetch(200, {
      version: 1,
      parks: { zion: { collectedAt: OLD } },
    });
    const parks = { zion: { collectedAt: OLD } };
    await expect(accountApi.merge(parks)).resolves.toEqual({
      version: 1,
      parks,
    });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/me/collection/merge");
    expect(init).toMatchObject({ method: "POST" });
    expect(JSON.parse(init?.body as string)).toEqual({ parks });
  });

  it("throws an error carrying the status on any non-2xx", async () => {
    mockFetch(401, { error: "signed-out" });
    await expect(accountApi.load()).rejects.toMatchObject({ status: 401 });
    mockFetch(404, { error: "not-found" });
    await expect(accountApi.put("zion", OLD)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("keeps the body's error code, when there is one", async () => {
    mockFetch(409, { error: "existing_account" });
    await expect(accountApi.merge({})).rejects.toMatchObject({ status: 409, code: "existing_account" });
    mockFetch(500);
    await expect(accountApi.load()).rejects.toMatchObject({ status: 500, code: undefined });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
    await expect(accountApi.load()).rejects.toMatchObject({ status: 502, code: undefined });
  });

  it("putWishlist() and removeWishlist() use the encoded wishlist path", async () => {
    const fetch = mockFetch(204);
    await accountApi.putWishlist("a/b", OLD);
    await accountApi.removeWishlist("zion");
    expect(fetch.mock.calls[0][0]).toBe("/api/me/wishlist/a%2Fb");
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "PUT", credentials: "same-origin" });
    expect(JSON.parse(fetch.mock.calls[0][1]?.body as string)).toEqual({ addedAt: OLD });
    expect(fetch.mock.calls[1][0]).toBe("/api/me/wishlist/zion");
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: "DELETE" });
  });
});
