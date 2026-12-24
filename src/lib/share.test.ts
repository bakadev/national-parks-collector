import { describe, expect, it } from "vitest";
import { PARKS } from "@/data/parks";
import { SHARE_ORDER, cleanShareName, decodeShare, encodeShare, orderedCollection, sharePath, shareTitle, sharedCollection } from "@/lib/share";

describe("share links", () => {
  it("covers every park exactly once", () => {
    expect(new Set(SHARE_ORDER).size).toBe(SHARE_ORDER.length);
    expect([...SHARE_ORDER].sort()).toEqual(PARKS.map((p) => p.slug).sort());
  });

  it("keeps the first 63 positions frozen (old links depend on them)", () => {
    // If this fails you reordered or removed a park. Append new parks at the end instead.
    expect(SHARE_ORDER.slice(0, 63).join(",")).toMatchInlineSnapshot(`"acadia,american-samoa,arches,badlands,big-bend,biscayne,black-canyon-of-the-gunnison,bryce-canyon,canyonlands,capitol-reef,carlsbad-caverns,channel-islands,congaree,crater-lake,cuyahoga-valley,death-valley,denali,dry-tortugas,everglades,gates-of-the-arctic,gateway-arch,glacier,glacier-bay,grand-canyon,grand-teton,great-basin,great-sand-dunes,great-smoky-mountains,guadalupe-mountains,haleakala,hawaii-volcanoes,hot-springs,indiana-dunes,isle-royale,joshua-tree,katmai,kenai-fjords,kings-canyon,kobuk-valley,lake-clark,lassen-volcanic,mammoth-cave,mesa-verde,mount-rainier,new-river-gorge,north-cascades,olympic,petrified-forest,pinnacles,redwood,rocky-mountain,saguaro,sequoia,shenandoah,theodore-roosevelt,virgin-islands,voyageurs,white-sands,wind-cave,wrangell-st-elias,yellowstone,yosemite,zion"`);
    expect(SHARE_ORDER[0]).toBe("acadia");
    expect(SHARE_ORDER[20]).toBe("gateway-arch");
    expect(SHARE_ORDER[62]).toBe("zion");
    expect(encodeShare(["acadia"])).toBe("1AQAAAAAAAAA");
    expect(encodeShare(["zion"])).toBe("1AAAAAAAAAEA");
    expect(encodeShare(["arches", "glacier", "zion"])).toMatchInlineSnapshot(`"1BAAgAAAAAEA"`);
  });

  it("round-trips any set of parks in a 12-character code", () => {
    const some = ["zion", "arches", "denali", "acadia"];
    const code = encodeShare(some);
    expect(code).toHaveLength(12);
    expect(code).toMatch(/^1[A-Za-z0-9_-]+$/);
    expect(decodeShare(code)).toEqual(["acadia", "arches", "denali", "zion"]);
    const all = PARKS.map((p) => p.slug);
    expect(decodeShare(encodeShare(all))).toHaveLength(63);
    expect(decodeShare(encodeShare([]))).toEqual([]);
  });

  it("ignores unknown slugs when encoding", () => {
    expect(encodeShare(["zion", "narnia"])).toBe(encodeShare(["zion"]));
  });

  it("rejects codes that are not ours", () => {
    for (const bad of [null, undefined, "", "1", "2AQAAAAAAAAA", "1AQAA AAA", "1%%%", "zion", "1" + "A".repeat(80)]) {
      expect(decodeShare(bad)).toBeNull();
    }
  });

  it("reads short and long codes without failing", () => {
    expect(decodeShare("1AQ")).toEqual(["acadia"]);
    expect(decodeShare("1AQAAAAAAAAAAAAAA")).toEqual(["acadia"]);
  });

  it("cleans names", () => {
    expect(cleanShareName("  Travis \n  W.  ")).toBe("Travis W.");
    expect(cleanShareName(null)).toBe("");
    expect(cleanShareName("x".repeat(90))).toHaveLength(40);
  });

  it("builds the path and the title", () => {
    expect(sharePath(["acadia"])).toBe("/share?c=1AQAAAAAAAAA");
    expect(sharePath(["acadia"], " Travis W ")).toBe("/share?c=1AQAAAAAAAAA&n=Travis+W");
    expect(shareTitle("Travis")).toBe("Travis’s collection");
    expect(shareTitle("")).toBe("A national parks collection");
  });

  it("builds a collection whose earliest park is the first A–Z", () => {
    const data = sharedCollection(["zion", "arches"]);
    expect(Object.keys(data.parks)).toEqual(["arches", "zion"]);
    expect(Date.parse(data.parks.arches.collectedAt)).toBeLessThan(Date.parse(data.parks.zion.collectedAt));
  });

  it("keeps a given order with made-up dates, never real ones", () => {
    const { parks } = orderedCollection(["zion", "arches"]);
    expect(Object.keys(parks)).toEqual(["zion", "arches"]);
    expect(Date.parse(parks.zion.collectedAt)).toBeLessThan(Date.parse(parks.arches.collectedAt));
    expect(parks.zion.collectedAt.startsWith("2000-01-01")).toBe(true);
  });
});
