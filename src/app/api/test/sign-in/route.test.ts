import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const request = (body: unknown) =>
  new Request("http://localhost/api/test/sign-in", {
    method: "POST",
    body: JSON.stringify(body),
  });

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/test/sign-in", () => {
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
});
