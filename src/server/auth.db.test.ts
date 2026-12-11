import { beforeEach, describe, expect, it } from "vitest";
import { createTestUser, resetDb } from "@/test/db";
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
});
