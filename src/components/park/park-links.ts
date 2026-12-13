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
