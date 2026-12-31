// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Pictures finish only when `finish` says so, so a flood stays in the real queue.
const drawing = vi.hoisted(() => ({ done: [] as Array<() => void>, open: false }));
vi.mock("./render", async (original) => ({
  ...(await original<typeof import("./render")>()),
  drawCard: vi.fn(async () => {
    if (!drawing.open) await new Promise<void>((resolve) => drawing.done.push(resolve));
    return Buffer.from("jpeg");
  }),
}));

type Handler = (req: Request) => Promise<Response>;
let link: Handler;
let preview: Handler;

beforeEach(async () => {
  // Fresh limits and a fresh queue each time.
  vi.resetModules();
  drawing.done = [];
  drawing.open = false;
  ({ GET: link } = await import("@/app/share/image/route"));
  ({ POST: preview } = await import("@/app/api/share/preview/route"));
});
afterEach(() => vi.useRealTimers());

function finish() {
  drawing.open = true;
  for (const done of drawing.done.splice(0)) done();
}

const FLOOD = "198.51.100.1";
const VISITOR = "203.0.113.7";
let made = 0;

/** A guest link's picture, different every time. The visitor can put what they like before the proxy's own entry. */
const askLink = (address: string, fake = "") =>
  link(new Request(`http://localhost/share/image?c=1hAMAAAAAAEA&n=N${made++}`, { headers: { "x-forwarded-for": fake + address } }));
const askPreview = (address: string) =>
  preview(
    new Request("http://localhost/api/share/preview", {
      method: "POST",
      headers: { "x-forwarded-for": address },
      body: JSON.stringify({ parks: ["zion"], name: `N${made++}` }),
    }),
  );

describe("one address asking for too many pictures", () => {
  it.each([
    ["GET /share/image", (i: number) => askLink(FLOOD, `192.0.2.${i}, `)],
    ["POST /api/share/preview", () => askPreview(FLOOD)],
  ])("%s: a flood gets 429s, and another address still gets its picture", async (_name, ask) => {
    const flood = Array.from({ length: 40 }, (_, i) => ask(i));
    const link = askLink(VISITOR);
    const ownPreview = askPreview(VISITOR);
    // Let every request reach the queue or be refused before anything finishes.
    await new Promise((resolve) => setTimeout(resolve, 50));
    finish();

    const answers = await Promise.all(flood);
    const refused = answers.filter((res) => res.status === 429);
    expect(refused).toHaveLength(32);
    expect(answers.filter((res) => res.status === 200)).toHaveLength(8);
    expect(Number(refused[0].headers.get("retry-after"))).toBeGreaterThan(0);
    expect(refused[0].headers.get("cache-control")).toBe("no-store");
    expect((await link).status).toBe(200);
    expect((await ownPreview).status).toBe(200);
  });

  it("asking one at a time is limited too, until the minute is up", async () => {
    vi.useFakeTimers();
    drawing.open = true;
    for (let i = 0; i < 120; i++) expect((await askLink(FLOOD)).status).toBe(200);
    const refused = await askLink(FLOOD);
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("60");
    expect((await askPreview(FLOOD)).status).toBe(429);
    expect((await askLink(VISITOR)).status).toBe(200);
    vi.advanceTimersByTime(60_000);
    expect((await askLink(FLOOD)).status).toBe(200);
  });
});
