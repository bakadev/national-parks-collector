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
});
