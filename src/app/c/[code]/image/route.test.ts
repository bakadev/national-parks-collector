// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BusyError, shareCard } from "@/server/share-picture";
import { lookUpShared } from "@/server/share-repo";
import { GET } from "./route";

vi.mock("@/server/share-repo", () => ({ lookUpShared: vi.fn() }));
vi.mock("@/server/share-picture", async (original) => ({
  ...(await original<typeof import("@/server/share-picture")>()),
  shareCard: vi.fn(async () => Buffer.from("jpeg")),
}));

const find = vi.mocked(lookUpShared);
const draw = vi.mocked(shareCard);
const get = (query = "", code = "abcdefghij") =>
  GET(new Request(`http://localhost/c/${code}/image${query}`), { params: Promise.resolve({ code }) });

beforeEach(() => {
  vi.clearAllMocks();
  find.mockResolvedValue({ name: "Sam", parks: ["zion", "arches"], show: { map: false, milestones: true }, visits: [] });
});

describe("GET /c/[code]/image", () => {
  it("draws the card for what the link shows off, and nothing may keep it", async () => {
    const res = await get("?f=park-zion&s=map&v=anything");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(await res.text()).toBe("jpeg");
    expect(draw).toHaveBeenCalledWith({
      parks: ["zion", "arches"],
      ordered: true,
      name: "Sam",
      feature: { kind: "park", slug: "zion" },
      style: "map",
      size: "card",
    }, expect.any(AbortSignal));
  });

  it("never sees a hidden name", async () => {
    find.mockResolvedValue({ name: null, parks: ["zion"], show: { map: true, milestones: true }, visits: [] });
    await get();
    expect(draw.mock.calls[0][0].name).toBeNull();
  });

  it("is gone as soon as the link isn't on", async () => {
    find.mockResolvedValue(null);
    expect((await get()).status).toBe(404);
    expect(draw).not.toHaveBeenCalled();
  });

  it("gives the site card for a link with nothing collected", async () => {
    find.mockResolvedValue({ name: "Sam", parks: [], show: { map: true, milestones: true }, visits: [] });
    const res = await get();
    expect(res.status).toBe(200);
    expect(draw).not.toHaveBeenCalled();
  });

  it("asks for a retry when too many are waiting", async () => {
    draw.mockRejectedValueOnce(new BusyError());
    const res = await get();
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("1");
  });
});
