import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

// Only the failure test reaches these: every other case answers before touching auth or the database.
vi.mock("@/server/auth", () => ({
  getAuth: () => ({
    $context: Promise.resolve({
      test: {
        createUser: (u: object) => ({ id: "u1", ...u }),
        saveUser: () => Promise.reject(new Error("connection refused")),
        getCookies: () => Promise.resolve([]),
      },
    }),
  }),
}));
vi.mock("@/server/db/client", () => ({
  getDb: () => ({ select: () => ({ from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }) }) }),
}));

const request = (body: unknown) =>
  new Request("http://localhost/api/test/sign-in", {
    method: "POST",
    body: JSON.stringify(body),
  });

afterEach(() => vi.unstubAllEnvs());
beforeEach(() => vi.stubEnv("BETTER_AUTH_URL", "http://127.0.0.1:3217"));

describe("POST /api/test/sign-in", () => {
  it.each([
    ["a public host", "https://parks.example.com"],
    ["a host that only starts with localhost", "http://localhost.example.com"],
    ["no BETTER_AUTH_URL", ""],
    ["a malformed BETTER_AUTH_URL", "not a url"],
  ])("is 404 even with E2E_AUTH=1 when BETTER_AUTH_URL is %s", async (_label, url) => {
    vi.stubEnv("E2E_AUTH", "1");
    vi.stubEnv("BETTER_AUTH_URL", url);
    const res = await POST(request({ email: "a@b.test", name: "A" }));
    expect(res.status).toBe(404);
  });

  it.each(["http://localhost:3217", "http://127.0.0.1:3217"])("serves %s", async (url) => {
    vi.stubEnv("E2E_AUTH", "1");
    vi.stubEnv("BETTER_AUTH_URL", url);
    const res = await POST(request({ name: "A" }));
    expect(res.status).toBe(400);
  });

  it("is 404 when E2E_AUTH is unset", async () => {
    vi.stubEnv("E2E_AUTH", "");
    const res = await POST(request({ email: "a@b.test", name: "A" }));
    expect(res.status).toBe(404);
  });

  it("is 404 in production when E2E_AUTH is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("E2E_AUTH", "");
    const res = await POST(request({ email: "a@b.test", name: "A" }));
    expect(res.status).toBe(404);
  });

  it("is 404 for any value other than 1", async () => {
    vi.stubEnv("E2E_AUTH", "true");
    const res = await POST(request({ email: "a@b.test", name: "A" }));
    expect(res.status).toBe(404);
  });

  it.each([
    ["no email", { name: "A" }],
    ["email without @", { email: "nope", name: "A" }],
    ["no name", { email: "a@b.test" }],
    ["name over 40 characters", { email: "a@b.test", name: "x".repeat(41) }],
  ])("is 400 for %s", async (_label, body) => {
    vi.stubEnv("E2E_AUTH", "1");
    const res = await POST(request(body));
    expect(res.status).toBe(400);
  });

  it("is 400 for a body that is not JSON", async () => {
    vi.stubEnv("E2E_AUTH", "1");
    const res = await POST(
      new Request("http://localhost/api/test/sign-in", { method: "POST", body: "{" }),
    );
    expect(res.status).toBe(400);
  });

  it("is a clean 500, logging only the message, when saving the user fails", async () => {
    vi.stubEnv("E2E_AUTH", "1");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(request({ email: "a@b.test", name: "A" }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "sign-in failed" });
    expect(log).toHaveBeenCalledWith("Test sign-in failed:", "connection refused");
    log.mockRestore();
  });
});
