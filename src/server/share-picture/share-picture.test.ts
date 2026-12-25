// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MILESTONES } from "@/data/milestones";
import { PARKS } from "@/data/parks";
import { CARD_SIZES, parseFeature, type CardSize } from "@/lib/share-card";
import { statesWithParks } from "@/lib/parks";
import { BusyError, cardKey, createCardMaker, shareCard, type CardInput } from "./index";
import { drawCard, drawableName, wallLayout } from "./render";

const ALL = PARKS.map((p) => p.slug);
const input = (over: Partial<CardInput> = {}): CardInput => ({
  parks: ALL.slice(0, 5),
  ordered: true,
  name: "Sam",
  feature: { kind: "all" },
  style: "art",
  size: "card",
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Fails the test if the picture maker reaches for the network. */
function noNetwork() {
  const fetched = vi.fn(() => {
    throw new Error("network");
  });
  vi.stubGlobal("fetch", fetched);
  return fetched;
}

describe("pictures", () => {
  it.each(Object.keys(CARD_SIZES) as CardSize[])("draws %s at its exact size, whatever the count", { timeout: 60_000 }, async (size) => {
    for (const n of [1, 2, 5, 12, 20, 63]) {
      const jpeg = await drawCard(input({ parks: ALL.slice(0, n), size }));
      const meta = await sharp(jpeg).metadata();
      expect({ format: meta.format, width: meta.width, height: meta.height }).toEqual({ format: "jpeg", ...CARD_SIZES[size] });
      expect(jpeg.length).toBeLessThan(600_000);
    }
  });

  it.each(["art", "map", "green"] as const)("draws every kind of feature in the %s style", { timeout: 60_000 }, async (style) => {
    for (const f of [null, "park-zion", "badge-m5", "state-ut", "state-dc"]) {
      for (const size of Object.keys(CARD_SIZES) as CardSize[]) {
        const jpeg = await drawCard(input({ parks: ALL, feature: parseFeature(f), style, size }));
        expect((await sharp(jpeg).metadata()).width).toBe(CARD_SIZES[size].width);
      }
    }
  });

  it("draws every park, badge and state name without fetching a font", { timeout: 60_000 }, async () => {
    const fetched = noNetwork();
    const names = [...PARKS.map((p) => p.name), ...MILESTONES.map((m) => m.name)].join(" ");
    // Every character of ours, in one name each, so a missing glyph would send it looking.
    for (const chars of [[...new Set(names)].join("").trim(), "Aa0ÀÿĀſȘț–’“”…"]) {
      expect(drawableName(chars)).toBe(chars);
      await drawCard(input({ name: chars }));
    }
    for (const code of ["HI", "AK", "DC"].filter((c) => statesWithParks().includes(c))) {
      await drawCard(input({ parks: ALL, feature: { kind: "state", code } }));
    }
    expect(fetched).not.toHaveBeenCalled();
  });

  it("draws letters our fonts have, and leaves off a name they don't, fetching nothing", { timeout: 60_000 }, async () => {
    const fetched = noNetwork();
    const plain = await drawCard(input({ name: null }));
    expect((await drawCard(input({ name: "Zoë Łukasz" }))).equals(plain)).toBe(false);
    for (const name of ["سام", "Sam 🏔️", "山田", "Sam\u200d"]) {
      expect((await drawCard(input({ name }))).equals(plain)).toBe(true);
      expect(cardKey(input({ name }))).toBe(cardKey(input({ name: null })));
    }
    expect(fetched).not.toHaveBeenCalled();
  });

  it("shows everything for a feature these parks haven't earned", () => {
    const all = cardKey(input());
    expect(cardKey(input({ feature: { kind: "park", slug: "zion" } }))).toBe(all);
    expect(cardKey(input({ feature: { kind: "state", code: "UT" } }))).toBe(all);
    expect(cardKey(input({ feature: { kind: "badge", id: "ten" } }))).toBe(all);
    expect(cardKey(input({ feature: { kind: "park", slug: ALL[0] } }))).not.toBe(all);
  });

  it("keeps patches 100:120 and inside the picture's sides at every count", () => {
    for (const size of Object.keys(CARD_SIZES) as CardSize[]) {
      for (let n = 1; n <= 63; n++) {
        const boxes = wallLayout(n, size);
        for (const b of boxes) {
          expect(b.height / b.width).toBeCloseTo(1.2, 5);
          expect(b.left).toBeGreaterThanOrEqual(0);
          expect(b.left + b.width).toBeLessThanOrEqual(CARD_SIZES[size].width);
        }
        if (n < 13) expect(boxes).toHaveLength(n);
      }
    }
  });

  it("keeps the progress bar clear of the patches, however long the name", { timeout: 60_000 }, async () => {
    for (const size of ["square", "tall"] as const) {
      const top = Math.min(...wallLayout(63, size).map((b) => b.top));
      for (const name of ["Person 0", "Sam", "Wilhelmina Montgomery-Wentworth the Third"]) {
        const { data, info } = await sharp(await drawCard(input({ parks: ALL, name, size })))
          .extract({ left: 0, top: top - 24, width: CARD_SIZES[size].width, height: 20 })
          .raw()
          .toBuffer({ resolveWithObject: true });
        let orange = 0;
        for (let p = 0; p < data.length; p += info.channels) if (data[p] > 200 && data[p + 2] < 90) orange++;
        expect({ size, name, orange }).toEqual({ size, name, orange: 0 });
      }
    }
  });
});

describe("the maker", () => {
  const fallback = Buffer.from("fallback");
  const of = (i: number) => input({ name: `N${i}` });

  it("draws two at a time, queues twenty, then says it's busy", async () => {
    let running = 0;
    let most = 0;
    const releases: Array<() => void> = [];
    const draw = vi.fn(async (i: CardInput) => {
      most = Math.max(most, ++running);
      await new Promise<void>((r) => releases.push(r));
      running--;
      return Buffer.from(i.name!);
    });
    const make = createCardMaker(draw, async () => fallback);
    const all = Array.from({ length: 22 }, (_, i) => make(of(i)));
    await expect(make(of(22))).rejects.toBeInstanceOf(BusyError);
    // Asking again for one already on its way doesn't take a place.
    const again = make(of(3));
    let done = false;
    const settled = Promise.all([...all, again]).finally(() => (done = true));
    while (!done) {
      releases.splice(0).forEach((r) => r());
      await new Promise((r) => setTimeout(r));
    }
    const results = await settled;
    expect(results.map(String)).toEqual([...Array.from({ length: 22 }, (_, i) => `N${i}`), "N3"]);
    expect(most).toBe(2);
    expect(draw).toHaveBeenCalledTimes(22);
  });

  it("gives up a place in the queue once nobody is waiting for it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const releases: Array<() => void> = [];
    const draw = vi.fn(async (i: CardInput) => {
      await new Promise<void>((r) => releases.push(r));
      return Buffer.from(i.name!);
    });
    const make = createCardMaker(draw, async () => fallback);
    const people = Array.from({ length: 22 }, () => new AbortController());
    const all = people.map((p, i) => make(of(i), p.signal).then(String, (e: Error) => e.name));
    // Two people want 5: one of them leaving changes nothing.
    const other = make(of(5), new AbortController().signal).then(String);
    for (const i of [1, 5, 6, 7]) people[i].abort();
    // Their places are free at once, and asking for a dropped one starts it afresh.
    const late = [make(of(6)), make(of(30))].map((p) => p.then(String));
    await expect(make(of(31))).rejects.toBeInstanceOf(BusyError);

    let done = false;
    const settled = Promise.all([...all, other, ...late]).finally(() => (done = true));
    while (!done) {
      releases.splice(0).forEach((r) => r());
      await new Promise((r) => setTimeout(r));
    }
    const results = await settled;
    expect(results.slice(-3)).toEqual(["N5", "N6", "N30"]);
    expect([results[6], results[7]]).toEqual(["GoneError", "GoneError"]);
    // 1 was already being drawn, so it is finished and kept. 7 was never drawn.
    const drawn = draw.mock.calls.map(([i]) => i.name);
    expect(drawn).toContain("N1");
    expect(drawn).not.toContain("N7");
    expect(new Set(drawn).size).toBe(drawn.length);
    // Leaving is not a failure.
    expect(console.error).not.toHaveBeenCalled();
  });

  it("remembers forty pictures, dropping the one used longest ago", async () => {
    const draw = vi.fn(async (i: CardInput) => Buffer.from(i.name!));
    const make = createCardMaker(draw, async () => fallback);
    for (let i = 0; i < 40; i++) await make(of(i));
    await make(of(0));
    await make(of(40)); // pushes out 1
    expect(draw).toHaveBeenCalledTimes(41);
    await make(of(0));
    expect(draw).toHaveBeenCalledTimes(41);
    await make(of(1));
    expect(draw).toHaveBeenCalledTimes(42);
  });

  it("falls back to the site card when a draw fails, and tries again next time", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const draw = vi.fn().mockRejectedValueOnce(new Error("Sam zion")).mockResolvedValue(Buffer.from("ok"));
    const make = createCardMaker(draw, async () => fallback);
    expect(await make(of(1))).toBe(fallback);
    // Nothing about the collection reaches the log.
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/N1|acadia/);
    expect(String(await make(of(1)))).toBe("ok");
  });

  it("falls back to the real site card", async () => {
    const make = createCardMaker(async () => Promise.reject(new Error("no")));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await make(of(1))).equals(readFileSync("public/brand/share-card.jpg"))).toBe(true);
  });

  it("makes a real one end to end", async () => {
    expect((await sharp(await shareCard(input())).metadata()).width).toBe(1200);
  });
});

describe("built patch art", () => {
  it.each(["zion", "black-canyon-of-the-gunnison"])("%s is a 100:120 shield with clear corners", async (slug) => {
    for (const width of [280, 580]) {
      const { data, info } = await sharp(path.join("generated/share-art", `${slug}-${width}.png`))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([width, width * 1.2]);
      const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
      for (const [x, y] of [[2, 2], [width - 3, 2], [2, info.height - 3], [width - 3, info.height - 3]]) {
        expect(alpha(x, y)).toBe(0);
      }
      expect(alpha(width / 2, info.height / 2)).toBe(255);
    }
  });
});
