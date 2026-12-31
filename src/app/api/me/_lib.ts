import { getSessionUser, type SessionUser } from "@/server/auth";
import { clientAddress, createRateLimit } from "@/server/request-limits";

/** Marks a body that was missing, too long or not valid JSON. */
export const INVALID = Symbol("invalid-json");

/** A JSON response that is never cached. A 204 carries no body. */
export function json(body: unknown, status = 200): Response {
  const headers = { "Cache-Control": "no-store" };
  if (status === 204) return new Response(null, { status, headers });
  return Response.json(body, { status, headers });
}

export const noContent = (): Response => json(null, 204);
export const invalid = (): Response => json({ error: "invalid" }, 400);

/** The app's own origin: BETTER_AUTH_URL's (the request's own when unset, as in tests). */
function appOrigin(req: Request): string {
  const base = process.env.BETTER_AUTH_URL;
  try {
    return new URL(base || req.url).origin;
  } catch {
    return new URL(req.url).origin;
  }
}

/**
 * Defence in depth against cross-site writes (the session cookie is SameSite=Lax):
 * a mutation whose Origin isn't the app's own, or that a browser marks cross-site, is refused.
 * Clients that send neither header (curl, server-side) fall through to the session check.
 */
export function isCrossSite(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD") return false;
  const origin = req.headers.get("origin");
  if (origin !== null) return origin !== appOrigin(req);
  return req.headers.get("sec-fetch-site") === "cross-site";
}

// For all of /api/me together. Opening a page makes a few calls and each change makes one.
const take = createRateLimit({ most: 300, everyMs: 60_000 });

/** The signed-in user, or a 401 (403 for a cross-site write, 429 for too many calls) response to return as is. */
export async function requireUser(req: Request): Promise<SessionUser | Response> {
  if (isCrossSite(req)) return json({ error: "forbidden" }, 403);
  const wait = take(clientAddress(req));
  if (wait > 0) {
    const res = json({ error: "too-many-requests" }, 429);
    res.headers.set("Retry-After", String(wait));
    return res;
  }
  const user = await getSessionUser(req.headers);
  return user ?? json({ error: "signed-out" }, 401);
}

/** The largest real body, a signup with every park, is under 20 KB. */
const MOST_BYTES = 32 * 1024;

/** The parsed JSON body; INVALID when it is missing, malformed or over `most` bytes, where it stops reading. Never throws. */
export async function readJson(req: Request, most = MOST_BYTES): Promise<unknown | typeof INVALID> {
  try {
    const reader = req.body?.getReader();
    if (!reader) return INVALID;
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.length;
      if (size > most) {
        await reader.cancel();
        return INVALID;
      }
      chunks.push(part.value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return INVALID;
  }
}

/** The body as a plain object, or null. */
export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
