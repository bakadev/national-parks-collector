import { getIP } from "better-auth/api";
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestUser, resetDb, testDb } from "@/test/db";
import { signupMerge } from "./db/schema";
import { getAuth, getSessionUser } from "./auth";

type TestHelpers = {
  getAuthHeaders(opts: { userId: string }): Promise<Headers>;
};

async function headersFor(userId: string): Promise<Headers> {
  const ctx = (await getAuth().$context) as unknown as { test: TestHelpers };
  return ctx.test.getAuthHeaders({ userId });
}

describe("getSessionUser", () => {
  beforeEach(resetDb);

  it("returns the signed-in user", async () => {
    const { id } = await createTestUser({ name: "Rae Ranger" });
    const user = await getSessionUser(await headersFor(id));
    expect(user).toMatchObject({ id, name: "Rae Ranger", image: null });
  });

  it("returns null without a session", async () => {
    expect(await getSessionUser(new Headers())).toBeNull();
  });
});

describe("signup-merge allowance", () => {
  beforeEach(resetDb);

  const allowances = (id: string) => testDb().select().from(signupMerge).where(eq(signupMerge.userId, id));

  it("is granted when Better Auth creates a user, and bound to that user's first session only", async () => {
    const ctx = (await getAuth().$context) as unknown as {
      test: TestHelpers & {
        createUser(o: { email: string; name: string }): { id: string };
        saveUser(u: { id: string }): Promise<{ id: string }>;
      };
    };
    const { id } = await ctx.test.saveUser(ctx.test.createUser({ email: "fresh@example.test", name: "Fresh" }));
    expect(await allowances(id)).toEqual([expect.objectContaining({ userId: id, sessionId: null })]);
    const first = await getSessionUser(await ctx.test.getAuthHeaders({ userId: id }));
    await ctx.test.getAuthHeaders({ userId: id });
    expect(await allowances(id)).toEqual([expect.objectContaining({ userId: id, sessionId: first?.sessionId })]);
  });

  it("getSessionUser carries the session id", async () => {
    const { id } = await createTestUser();
    const user = await getSessionUser(await headersFor(id));
    expect(user?.sessionId).toEqual(expect.any(String));
  });
});

describe("auth configuration", () => {
  it("lets people delete their account", () => {
    expect(getAuth().options.user?.deleteUser?.enabled).toBe(true);
  });

  it("offers Google and keeps edited names across sign-ins", () => {
    const google = getAuth().options.socialProviders?.google;
    expect(google).toBeDefined();
    expect(
      (google as { overrideUserInfoOnSignIn?: boolean } | undefined)
        ?.overrideUserInfoOnSignIn,
    ).toBeFalsy();
  });
});

describe("the visitor's address", () => {
  it("is the one the proxy added, not one the visitor sent", () => {
    const headers = new Headers({ "x-forwarded-for": "198.51.100.1, 203.0.113.7" });
    expect(getIP(headers, getAuth().options)).toBe("203.0.113.7");
  });
});

describe("disabled Better Auth endpoints", () => {
  beforeEach(resetDb);

  // The app's own name edit goes through /api/me/profile (cleanDisplayName); these would bypass it.
  it.each(["/update-user", "/change-email"])("%s answers 404 even with a session, and changes nothing", async (path) => {
    const { id } = await createTestUser({ name: "Rae Ranger" });
    const headers = new Headers(await headersFor(id));
    headers.set("content-type", "application/json");
    headers.set("origin", process.env.BETTER_AUTH_URL!);
    const res = await getAuth().handler(
      new Request(`${process.env.BETTER_AUTH_URL}/api/auth${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name: "x".repeat(200), newEmail: "other@example.test" }),
      }),
    );
    expect(res.status).toBe(404);
    expect(await getSessionUser(await headersFor(id))).toMatchObject({ name: "Rae Ranger" });
  });

  it("still serves the session endpoint", async () => {
    const res = await getAuth().handler(new Request(`${process.env.BETTER_AUTH_URL}/api/auth/get-session`));
    expect(res.status).toBe(200);
  });
});

describe("test sign-in route", () => {
  beforeEach(resetDb);

  it("creates the user and sets a session cookie that getSessionUser accepts", async () => {
    const { POST } = await import("@/app/api/test/sign-in/route");
    const res = await POST(
      new Request("http://localhost/api/test/sign-in", {
        method: "POST",
        body: JSON.stringify({ email: "e2e@example.test", name: "E2E Ranger" }),
      }),
    );
    expect(res.status).toBe(200);
    const { id } = await res.json();
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    expect(cookie).toContain("session_token");
    const user = await getSessionUser(new Headers({ cookie }));
    expect(user).toMatchObject({ id, name: "E2E Ranger", email: "e2e@example.test" });
  });

  it("signs an existing email in as that same user, so a second browser gets the same account", async () => {
    const { POST } = await import("@/app/api/test/sign-in/route");
    const signIn = (email: string) =>
      POST(
        new Request("http://localhost/api/test/sign-in", {
          method: "POST",
          body: JSON.stringify({ email, name: "E2E Ranger" }),
        }),
      );
    const first = await signIn("again@example.test");
    const second = await signIn("Again@Example.test");
    expect(second.status).toBe(200);
    const { id } = await first.json();
    expect(await second.json()).toEqual({ id });
    const cookie = second.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    expect(await getSessionUser(new Headers({ cookie }))).toMatchObject({ id });
  });

  it("grants a signup merge only when it creates the user, never when it reuses one", async () => {
    const { POST } = await import("@/app/api/test/sign-in/route");
    const signIn = (email: string) =>
      POST(
        new Request("http://localhost/api/test/sign-in", {
          method: "POST",
          body: JSON.stringify({ email, name: "E2E Ranger" }),
        }),
      );
    const { id } = await (await signIn("grant@example.test")).json();
    const rows = () => testDb().select().from(signupMerge).where(eq(signupMerge.userId, id));
    expect(await rows()).toHaveLength(1);
    await testDb().delete(signupMerge).where(eq(signupMerge.userId, id));
    expect((await signIn("grant@example.test")).status).toBe(200);
    expect(await rows()).toHaveLength(0);
  });
});
