// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { shareCard } from "@/server/share-picture";
import { GET } from "./route";

vi.mock("@/server/share-picture", async (original) => ({
  ...(await original<typeof import("@/server/share-picture")>()),
  shareCard: vi.fn(async () => Buffer.from("jpeg")),
}));
const draw = vi.mocked(shareCard);
beforeEach(() => vi.clearAllMocks());

describe("GET /share/image", () => {
  it("draws a guest link's card, always the whole collection in the first style", async () => {
    const res = await GET(new Request("http://localhost/share/image?c=1hAMAAAAAAEA&n=%20Travis%20&f=park-zion&s=map"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(draw).toHaveBeenCalledWith({
      parks: ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"],
      ordered: false,
      name: "Travis",
      feature: { kind: "all" },
      style: "art",
      size: "card",
    }, expect.any(AbortSignal));
  });

  it.each(["", "?c=nope", "?c=1AAAAAAAAAAA"])("is 404 for a link that can't be read: %s", async (query) => {
    expect((await GET(new Request(`http://localhost/share/image${query}`))).status).toBe(404);
    expect(draw).not.toHaveBeenCalled();
  });
});
