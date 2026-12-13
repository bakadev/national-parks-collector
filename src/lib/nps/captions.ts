import "server-only";
import { isNpsUrl } from "./urls";

// Fetches nps.gov WebVTT caption files for /api/nps-captions. Browsers only load a cross-origin
// <track> with CORS, which nps.gov doesn't send (and it labels .vtt as binary/octet-stream).

const TIMEOUT_MS = 15_000;
export const MAX_CAPTION_BYTES = 256 * 1024;
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 200;
const VTT_SIGNATURE = /^\uFEFF?WEBVTT(?:[ \t\r\n]|$)/;

/** The canonical caption URL (no query or hash), or null unless it is https://www.nps.gov/nps-audiovideo/….vtt. */
export function captionUrl(raw: string | null): string | null {
  if (!raw || !isNpsUrl(raw)) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const ok =
    u.protocol === "https:" &&
    u.hostname === "www.nps.gov" &&
    u.port === "" &&
    u.username === "" &&
    u.password === "" &&
    u.pathname.startsWith("/nps-audiovideo/") &&
    u.pathname.toLowerCase().endsWith(".vtt");
  return ok ? u.origin + u.pathname : null;
}

// Small in-memory LRU (Map keeps insertion order), so repeat requests don't refetch nps.gov.
const cache = new Map<string, { body: string; expires: number }>();

export function clearCaptionCache() {
  cache.clear();
}

/** The caption file's text, or null if nps.gov fails, redirects, is too large or doesn't send WebVTT. */
export async function fetchCaptions(url: string): Promise<string | null> {
  const hit = cache.get(url);
  if (hit && hit.expires > Date.now()) {
    cache.delete(url);
    cache.set(url, hit);
    return hit.body;
  }
  cache.delete(url);

  const body = await fetchCapped(url);
  if (body === null || !VTT_SIGNATURE.test(body)) return null;

  cache.set(url, { body, expires: Date.now() + TTL_MS });
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  return body;
}

async function fetchCapped(url: string): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return null; // network error, redirect, AbortError or TimeoutError
  }
  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => {});
    return null;
  }
  const declared = Number(res.headers.get("Content-Length"));
  if (Number.isFinite(declared) && declared > MAX_CAPTION_BYTES) {
    await res.body.cancel().catch(() => {});
    return null;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_CAPTION_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null; // timed out or dropped mid-body
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(bytes);
}
