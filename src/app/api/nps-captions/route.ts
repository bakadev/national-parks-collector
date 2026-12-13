import { loadParkVideos } from "@/components/park/nps-loaders";
import { captionUrl, fetchCaptions } from "@/lib/nps/captions";
import { getPark } from "@/lib/parks";

// Serves an nps.gov WebVTT caption file from our own origin, so a <track> can load it.
// Only a caption file that the park's own NPS videos list is fetched: `park` must be one of our
// slugs (never a raw park code), and `url` must match one of that park's videos' captions
// (see src/lib/nps/captions.ts for the URL shape). The videos come from the page's 24h fetch cache.

const ONE_DAY_S = 86_400;

function error(message: string, status: number) {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      ...(status >= 500 ? { "Cache-Control": "no-store" } : {}),
    },
  });
}

/** True when one of the park's NPS videos lists this caption file. False without an NPS key. */
async function isParkCaption(slug: string | null, url: string): Promise<boolean> {
  const park = slug ? getPark(slug) : undefined;
  if (!park) return false;
  const videos = await loadParkVideos(park.npsParkCode);
  return (videos ?? []).some((v) => captionUrl(v.captionsVtt) === url);
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const url = captionUrl(params.get("url"));
  if (!url) return error("Bad caption URL", 400);
  if (!(await isParkCaption(params.get("park"), url))) return error("Captions not found", 404);

  const body = await fetchCaptions(url);
  if (body === null) return error("Captions unavailable", 502);

  return new Response(body, {
    headers: {
      "Content-Type": "text/vtt; charset=utf-8",
      "Cache-Control": `public, max-age=${ONE_DAY_S}, stale-while-revalidate=${ONE_DAY_S}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
