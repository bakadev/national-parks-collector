import type { Metadata } from "next";

export const SITE_NAME = "National Parks Collector";
export const SITE_URL = "https://nationalparkscollector.com";

/** The link-preview card: the home header art with the site's name on a banner. */
export const SOCIAL_IMAGE = {
  url: "/brand/share-card.jpg",
  width: 1200,
  height: 630,
  alt: "National Parks Collector: collect all 63 U.S. National Parks",
};

/** Open Graph and Twitter tags for a page, all with the same share card. */
export function socialMeta(title: string, description: string): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: { title, description, type: "website", siteName: SITE_NAME, images: [SOCIAL_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [SOCIAL_IMAGE] },
  };
}
