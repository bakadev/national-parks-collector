import type { Park } from "@/data/parks";

/** True for `https://www.nps.gov/...` URLs (the only host we link to or load images from). */
export function isNpsUrl(url: string): boolean {
  return url.startsWith("https://www.nps.gov/");
}

/** The park's nps.gov page: the API's `url` when it is an nps.gov link, else the park-code URL. */
export function npsHref(park: Pick<Park, "npsParkCode">, apiUrl?: string | null): string {
  return apiUrl && isNpsUrl(apiUrl) ? apiUrl : `https://www.nps.gov/${park.npsParkCode}/`;
}

export function mapsHref(park: Pick<Park, "name">): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${park.name} National Park`)}`;
}
