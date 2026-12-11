// Signs a throwaway user in for e2e tests. It ships in every build but answers 404
// unless E2E_AUTH=1 is set at request time (nothing in production sets it) and
// BETTER_AUTH_URL points at this machine (localhost or 127.0.0.1).
import { eq } from "drizzle-orm";
import { getAuth } from "@/server/auth";
import { getDb } from "@/server/db/client";
import { user as userTable } from "@/server/db/schema";

export const dynamic = "force-dynamic";

type TestHelpers = {
  createUser(overrides: { email: string; name: string }): { id: string };
  saveUser(user: { id: string }): Promise<{ id: string }>;
  getCookies(opts: { userId: string; domain?: string }): Promise<
    Array<{
      name: string;
      value: string;
      path: string;
      httpOnly?: boolean;
      secure?: boolean;
      sameSite?: "Lax" | "Strict" | "None";
      expires?: number;
    }>
  >;
};

/** The id for an email: the existing user's, so a second browser signs in as the same person, or a new user's. */
async function userIdFor(test: TestHelpers, email: string, name: string): Promise<string> {
  const [existing] = await getDb()
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.email, email))
    .limit(1);
  if (existing) return existing.id;
  // saveUser runs Better Auth's create hooks, so a new user gets its signup-merge allowance
  // (bound to the session getCookies creates next) exactly as a Google signup does.
  return (await test.saveUser(test.createUser({ email, name }))).id;
}

/** True only when the app's own URL is on this machine. */
function servedLocally(): boolean {
  try {
    const { hostname } = new URL(process.env.BETTER_AUTH_URL ?? "");
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  if (process.env.E2E_AUTH !== "1" || !servedLocally()) return new Response(null, { status: 404 });

  const body: unknown = await req.json().catch(() => null);
  const { email, name } = (body ?? {}) as Record<string, unknown>;
  if (
    typeof email !== "string" ||
    !email.includes("@") ||
    typeof name !== "string" ||
    name.length === 0 ||
    name.length > 40
  ) {
    return Response.json({ error: "email and name (max 40) are required" }, { status: 400 });
  }

  const ctx = (await getAuth().$context) as unknown as { test?: TestHelpers };
  const test = ctx.test;
  if (!test) return new Response(null, { status: 404 });

  try {
    // Better Auth stores emails lowercased.
    const id = await userIdFor(test, email.toLowerCase(), name);
    const cookies = await test.getCookies({ userId: id });
    const res = Response.json({ id });
    for (const c of cookies) {
      const parts = [`${c.name}=${c.value}`, `Path=${c.path}`];
      if (c.httpOnly) parts.push("HttpOnly");
      if (c.secure) parts.push("Secure");
      if (c.sameSite) parts.push(`SameSite=${c.sameSite}`);
      if (c.expires) parts.push(`Expires=${new Date(c.expires * 1000).toUTCString()}`);
      res.headers.append("Set-Cookie", parts.join("; "));
    }
    return res;
  } catch (err) {
    console.error("Test sign-in failed:", err instanceof Error ? err.message : String(err));
    return Response.json({ error: "sign-in failed" }, { status: 500 });
  }
}
