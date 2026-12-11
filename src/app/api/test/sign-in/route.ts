// Signs a throwaway user in for e2e tests. Answers 404 unless E2E_AUTH=1 is set
// at request time; nothing in production configuration sets it.
import { getAuth } from "@/server/auth";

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

export async function POST(req: Request) {
  if (process.env.E2E_AUTH !== "1") return new Response(null, { status: 404 });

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

  const user = await test.saveUser(test.createUser({ email, name }));
  const cookies = await test.getCookies({ userId: user.id });
  const res = Response.json({ id: user.id });
  for (const c of cookies) {
    const parts = [`${c.name}=${c.value}`, `Path=${c.path}`];
    if (c.httpOnly) parts.push("HttpOnly");
    if (c.secure) parts.push("Secure");
    if (c.sameSite) parts.push(`SameSite=${c.sameSite}`);
    if (c.expires) parts.push(`Expires=${new Date(c.expires * 1000).toUTCString()}`);
    res.headers.append("Set-Cookie", parts.join("; "));
  }
  return res;
}
