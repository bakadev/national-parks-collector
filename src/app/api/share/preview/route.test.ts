// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shareCard } from "@/server/share-picture";
import { POST } from "./route";

vi.mock("@/server/db/client", () => ({
  getDb: () => {
    throw new Error("a guest's preview must not reach the database");
  },
}));
vi.mock("@/server/share-picture", async (original) => ({
  ...(await original<typeof import("@/server/share-picture")>()),
  shareCard: vi.fn(async () => Buffer.from("jpeg")),
}));
const draw = vi.mocked(shareCard);
const logs = (["log", "info", "warn", "error", "debug"] as const).map((m) => [m, vi.spyOn(console, m)] as const);
beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  for (const [, spy] of logs) expect(spy).not.toHaveBeenCalled();
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request("http://localhost/api/share/preview", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /api/share/preview", () => {
  it("draws the same card the guest's link will have, and keeps nothing", async () => {
    const res = await post({ parks: ["zion", "arches"], name: " Sam " });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(draw).toHaveBeenCalledWith({
      parks: ["arches", "zion"],
      ordered: false,
      name: "Sam",
      feature: { kind: "all" },
      style: "art",
      size: "card",
    }, expect.any(AbortSignal));
  });

  it.each([
    ["no parks", { parks: [], name: "" }],
    ["an unknown park", { parks: ["narnia"], name: "" }],
    ["parks that aren't a list", { parks: "zion", name: "" }],
    ["a name that isn't text", { parks: ["zion"], name: 5 }],
    ["something that isn't JSON", "{nope"],
    ["far too much", { parks: ["zion"], name: "x".repeat(5000) }],
  ])("refuses %s with 400", async (_n, body) => {
    expect((await post(body)).status).toBe(400);
    expect(draw).not.toHaveBeenCalled();
  });

  it("refuses another site", async () => {
    expect((await post({ parks: ["zion"], name: "" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post({ parks: ["zion"], name: "" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
});
