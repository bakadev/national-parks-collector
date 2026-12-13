// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_CAPTION_BYTES, clearCaptionCache } from "@/lib/nps/captions";
import { GET } from "./route";

vi.mock("server-only", () => ({}));

const VTT_URL = "https://www.nps.gov/nps-audiovideo/legacy/closed-caption/yose-bighornsheep.vtt";
const VTT = "WEBVTT\n\n00:00.000 --> 00:02.000\nBighorn sheep\n";

const get = (url: string | null) =>
  GET(new Request(`http://localhost/api/nps-captions${url === null ? "" : `?url=${encodeURIComponent(url)}`}`));

const ok = (body: BodyInit, headers: Record<string, string> = {}) => new Response(body, { status: 200, headers });

beforeEach(() => clearCaptionCache());
afterEach(() => vi.unstubAllGlobals());

describe("GET /api/nps-captions", () => {
  it("serves an nps.gov caption file as text/vtt from our own origin", async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(VTT, { "Content-Type": "binary/octet-stream" }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await get(VTT_URL);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/vtt; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toContain("max-age=");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await res.text()).toBe(VTT);
    expect(fetchMock).toHaveBeenCalledWith(VTT_URL, expect.objectContaining({ redirect: "error" }));
  });

  it("drops the query and hash before fetching, and serves repeats from its cache", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ok(VTT));
    vi.stubGlobal("fetch", fetchMock);

    expect((await get(`${VTT_URL}?v=1#t=3`)).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(VTT_URL, expect.anything());
    const again = await get(`${VTT_URL}?v=2`);
    expect(again.status).toBe(200);
    expect(await again.text()).toBe(VTT);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("accepts a byte-order mark before the WebVTT signature", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(`﻿${VTT}`)));
    expect((await get(VTT_URL)).status).toBe(200);
  });

  it.each([
    ["missing", null],
    ["another host", "https://example.com/nps-audiovideo/captions.vtt"],
    ["a look-alike host", "https://www.nps.govhttps://example.com/a.vtt"],
    ["userinfo before another host", "https://www.nps.gov@evil.com/nps-audiovideo/a.vtt"],
    ["userinfo on nps.gov", "https://user@www.nps.gov/nps-audiovideo/a.vtt"],
    ["another port", "https://www.nps.gov:444/nps-audiovideo/a.vtt"],
    ["an nps.gov-prefixed host", "https://www.nps.gov.evil.com/nps-audiovideo/a.vtt"],
    ["protocol-relative", "//www.nps.gov/nps-audiovideo/a.vtt"],
    ["a .vtt only in the query", "https://www.nps.gov/nps-audiovideo/a.htm?x.vtt"],
    ["not a .vtt file", "https://www.nps.gov/nps-audiovideo/index.htm"],
    ["outside /nps-audiovideo/", "https://www.nps.gov/yose/a.vtt"],
    ["plain http", "http://www.nps.gov/nps-audiovideo/a.vtt"],
  ])("refuses a url that is %s without fetching", async (_, url) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await get(url);
    expect(res.status).toBe(400);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["a 404", () => Promise.resolve(new Response("nope", { status: 404 }))],
    ["a network error", () => Promise.reject(new TypeError("fetch failed"))],
    ["a redirect (refused by redirect: error)", () => Promise.reject(new TypeError("unexpected redirect"))],
    ["an AbortError", () => Promise.reject(new DOMException("aborted", "AbortError"))],
    ["a TimeoutError", () => Promise.reject(new DOMException("timed out", "TimeoutError"))],
    ["a body that isn't WebVTT", () => Promise.resolve(ok("<html>"))],
    ["a signature run into other text", () => Promise.resolve(ok("WEBVTTX\n"))],
  ])("answers 502, uncached, for %s", async (_, impl) => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(impl));
    const res = await get(VTT_URL);
    expect(res.status).toBe(502);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("refuses a declared Content-Length over the cap without reading the body", async () => {
    const cancel = vi.fn();
    const pull = vi.fn();
    const body = new ReadableStream({ pull, cancel });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(body, { "Content-Length": String(MAX_CAPTION_BYTES + 1) })));
    expect((await get(VTT_URL)).status).toBe(502);
    expect(cancel).toHaveBeenCalled();
  });

  it("stops reading and cancels the stream once an undeclared body passes the cap", async () => {
    const chunk = new TextEncoder().encode(`WEBVTT\n\n${"x".repeat(300_000)}`);
    let pulls = 0;
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls++;
        if (pulls > 100) controller.close(); // a safety stop; the route must cancel long before this
        else controller.enqueue(chunk);
      },
      cancel,
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(body)));
    expect((await get(VTT_URL)).status).toBe(502);
    expect(cancel).toHaveBeenCalled();
    expect(pulls).toBeLessThan(10);
  });

  it("counts bytes, not characters, against the cap", async () => {
    // 2-byte characters: under the cap in UTF-16 code units, over it in bytes.
    const text = `WEBVTT\n\n${"é".repeat(MAX_CAPTION_BYTES / 2 + 10)}`;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok(text)));
    expect((await get(VTT_URL)).status).toBe(502);
  });
});
