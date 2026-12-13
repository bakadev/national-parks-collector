// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const VTT_URL = "https://www.nps.gov/nps-audiovideo/legacy/closed-caption/yose-bighornsheep.vtt";
const VTT = "WEBVTT\n\n00:00.000 --> 00:02.000\nBighorn sheep\n";

const get = (url: string | null) =>
  GET(new Request(`http://localhost/api/nps-captions${url === null ? "" : `?url=${encodeURIComponent(url)}`}`));

afterEach(() => vi.unstubAllGlobals());

describe("GET /api/nps-captions", () => {
  it("serves an nps.gov caption file as text/vtt from our own origin", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(VTT, { status: 200, headers: { "Content-Type": "binary/octet-stream" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await get(VTT_URL);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/vtt; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toContain("max-age=");
    expect(await res.text()).toBe(VTT);
    expect(fetchMock).toHaveBeenCalledWith(VTT_URL, expect.objectContaining({ redirect: "error" }));
  });

  it.each([
    ["missing", null],
    ["another host", "https://example.com/captions.vtt"],
    ["a look-alike host", "https://www.nps.govhttps://example.com/a.vtt"],
    ["not a .vtt file", "https://www.nps.gov/yose/index.htm"],
    ["plain http", "http://www.nps.gov/a.vtt"],
  ])("refuses a url that is %s without fetching", async (_, url) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await get(url);
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 502 when nps.gov fails, errors or does not send WebVTT", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("nope", { status: 404 })));
    expect((await get(VTT_URL)).status).toBe(502);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    expect((await get(VTT_URL)).status).toBe(502);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })));
    expect((await get(VTT_URL)).status).toBe(502);
  });
});
