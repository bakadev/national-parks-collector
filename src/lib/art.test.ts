import { describe, expect, test } from "vitest";
import { buildArtIndex } from "@/lib/art-index";

describe("buildArtIndex", () => {
  test("prefers webp per slug, keeps placeholder, ignores non-art files", () => {
    expect(
      buildArtIndex(["zion.png", "zion.webp", "placeholder.webp", "README.md"], ["m5.webp"]),
    ).toEqual({
      patches: { zion: "/patches/zion.webp", placeholder: "/patches/placeholder.webp" },
      badges: { m5: "/badges/m5.webp" },
    });
  });

  test("orders webp, jpg, png, svg", () => {
    const { patches } = buildArtIndex(
      ["a.svg", "a.png", "b.svg", "b.jpg", "b.png", "c.svg", "placeholder.svg", "placeholder.png"],
      [],
    );
    expect(patches).toEqual({
      a: "/patches/a.png",
      b: "/patches/b.jpg",
      c: "/patches/c.svg",
      placeholder: "/patches/placeholder.png",
    });
  });
});
