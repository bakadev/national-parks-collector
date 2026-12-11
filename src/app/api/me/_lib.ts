import { getSessionUser, type SessionUser } from "@/server/auth";

/** Marks a body that was missing or not valid JSON. */
export const INVALID = Symbol("invalid-json");

/** A JSON response that is never cached. A 204 carries no body. */
export function json(body: unknown, status = 200): Response {
  const headers = { "Cache-Control": "no-store" };
  if (status === 204) return new Response(null, { status, headers });
  return Response.json(body, { status, headers });
}

export const noContent = (): Response => json(null, 204);
export const invalid = (): Response => json({ error: "invalid" }, 400);

/** The signed-in user, or a 401 response to return as is. */
export async function requireUser(req: Request): Promise<SessionUser | Response> {
  const user = await getSessionUser(req.headers);
  return user ?? json({ error: "signed-out" }, 401);
}

/** The parsed JSON body; INVALID when it is missing or malformed. Never throws. */
export async function readJson(req: Request): Promise<unknown | typeof INVALID> {
  try {
    return await req.json();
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
