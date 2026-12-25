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

export type SocialImage = { url: string; width: number; height: number; alt: string };

/** Open Graph and Twitter tags for a page, with the site's share card unless it has a picture of its own. */
export function socialMeta(
  title: string,
  description: string,
  image: SocialImage = SOCIAL_IMAGE,
): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: { title, description, type: "website", siteName: SITE_NAME, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
