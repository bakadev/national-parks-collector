import { isNpsUrl } from "@/lib/nps/urls";

// Serves an nps.gov WebVTT caption file from our own origin. Browsers only load a cross-origin
// <track> with CORS, which nps.gov doesn't send (and it labels .vtt as binary/octet-stream).
// Only https://www.nps.gov/*.vtt is fetched, redirects are refused, so this can't fetch anything else.

const TIMEOUT_MS = 15_000;
const MAX_BYTES = 1_000_000;
const ONE_DAY_S = 86_400;

function captionUrl(raw: string | null): string | null {
  if (!raw || !isNpsUrl(raw)) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === "www.nps.gov" && u.pathname.toLowerCase().endsWith(".vtt")
      ? u.href
      : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const url = captionUrl(new URL(request.url).searchParams.get("url"));
  if (!url) return new Response("Bad caption URL", { status: 400 });

  let body: string;
  try {
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return new Response("Captions unavailable", { status: 502 });
    body = await res.text();
  } catch {
    return new Response("Captions unavailable", { status: 502 });
  }
  if (body.length > MAX_BYTES || !body.replace(/^﻿/, "").startsWith("WEBVTT")) {
    return new Response("Captions unavailable", { status: 502 });
  }

  return new Response(body, {
    headers: {
      "Content-Type": "text/vtt; charset=utf-8",
      "Cache-Control": `public, max-age=${ONE_DAY_S}, stale-while-revalidate=${ONE_DAY_S}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
