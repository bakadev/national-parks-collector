import { captionUrl, fetchCaptions } from "@/lib/nps/captions";

// Serves an nps.gov WebVTT caption file from our own origin, so a <track> can load it.
// Only https://www.nps.gov/nps-audiovideo/….vtt is fetched (see src/lib/nps/captions.ts).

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

export async function GET(request: Request) {
  const url = captionUrl(new URL(request.url).searchParams.get("url"));
  if (!url) return error("Bad caption URL", 400);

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
