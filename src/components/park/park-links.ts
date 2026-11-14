import type { Park } from "@/data/parks";
import { parkFullName } from "@/lib/parks";

/** True for `https://www.nps.gov/...` URLs (the only host we link to or load images from). */
export function isNpsUrl(url: string): boolean {
  return url.startsWith("https://www.nps.gov/");
}

/** True for an `https:` link on nps.gov or any of its subdomains (e.g. alert "More info" links). */
export function isNpsLink(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "nps.gov" || u.hostname.endsWith(".nps.gov"));
  } catch {
    return false;
  }
}

/** The park's nps.gov page: the API's `url` when it is an nps.gov link, else the park-code URL. */
export function npsHref(park: Pick<Park, "npsParkCode">, apiUrl?: string | null): string {
  return apiUrl && isNpsUrl(apiUrl) ? apiUrl : `https://www.nps.gov/${park.npsParkCode}/`;
}

export function mapsHref(park: Pick<Park, "slug" | "name">): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parkFullName(park))}`;
}
