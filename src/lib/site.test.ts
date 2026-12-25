import { describe, expect, it } from "vitest";
import { SITE_URL, SOCIAL_IMAGE, socialMeta } from "./site";

describe("site social metadata", () => {
  it("points at the production site", () => {
    expect(SITE_URL).toBe("https://nationalparkscollector.com");
  });

  it("uses the 1200×630 share card", () => {
    expect(SOCIAL_IMAGE).toEqual({
      url: "/brand/share-card.jpg",
      width: 1200,
      height: 630,
      alt: "National Parks Collector: collect all 63 U.S. National Parks",
    });
  });

  it("uses a page's own picture when it has one", () => {
    const image = { url: "/c/abc/image", width: 1200, height: 630, alt: "Zion" };
    const meta = socialMeta("Zion", "1 of 63", image);
    expect(meta.openGraph).toMatchObject({ images: [image] });
    expect(meta.twitter).toMatchObject({ images: [image] });
  });

  it("builds Open Graph and large-image Twitter tags with the card", () => {
    const meta = socialMeta("Sam’s collection", "5 of 63 national parks collected");
    expect(meta.openGraph).toEqual({
      title: "Sam’s collection",
      description: "5 of 63 national parks collected",
      type: "website",
      siteName: "National Parks Collector",
      images: [SOCIAL_IMAGE],
    });
    expect(meta.twitter).toEqual({
      card: "summary_large_image",
      title: "Sam’s collection",
      description: "5 of 63 national parks collected",
      images: [SOCIAL_IMAGE],
    });
  });
});
