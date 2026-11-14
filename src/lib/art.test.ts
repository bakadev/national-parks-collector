import { describe, expect, test } from "vitest";
import { buildArtIndex } from "@/lib/art";

describe("buildArtIndex", () => {
  test("prefers webp per slug, keeps placeholder, ignores non-art files", () => {
    expect(
      buildArtIndex(["zion.png", "zion.webp", "placeholder.webp", "README.md"], ["m5.webp"]),
    ).toEqual({
      patches: { zion: "/patches/zion.webp", placeholder: "/patches/placeholder.webp" },
      badges: { m5: "/badges/m5.webp" },
    });
  });
});
