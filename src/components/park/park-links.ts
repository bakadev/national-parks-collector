import type { Park } from "@/data/parks";
import { isNpsLink, isNpsUrl } from "@/lib/nps/urls";
import { parkFullName } from "@/lib/parks";

export { isNpsLink, isNpsUrl };

/** The park's nps.gov page: the API's `url` when it is an nps.gov link, else the park-code URL. */
export function npsHref(park: Pick<Park, "npsParkCode">, apiUrl?: string | null): string {
  return apiUrl && isNpsUrl(apiUrl) ? apiUrl : `https://www.nps.gov/${park.npsParkCode}/`;
}

export function mapsHref(park: Pick<Park, "slug" | "name">): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parkFullName(park))}`;
}

/** The park's NPS photos and multimedia page, the target of the "More … on NPS ↗" links. */
export function photosHref(park: Pick<Park, "npsParkCode">): string {
  return `https://www.nps.gov/${park.npsParkCode}/learn/photosmultimedia/index.htm`;
}

/**
 * Our same-origin copy of an nps.gov caption file (src/app/api/nps-captions), so a <track> can load it.
 * The route only serves a file that the park's own NPS videos list, so it needs the park's slug.
 */
export function captionsHref(parkSlug: string, vttUrl: string): string {
  return `/api/nps-captions?park=${encodeURIComponent(parkSlug)}&url=${encodeURIComponent(vttUrl)}`;
}
