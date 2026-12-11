// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const calls = vi.hoisted(() => [] as string[]);
const env = vi.hoisted(() => ({ serverEnv: vi.fn() }));
vi.mock("./server/db/migrate", () => ({ runMigrations: vi.fn(async () => void calls.push("migrate")) }));
vi.mock("./server/env", () => env);

import { register } from "./instrumentation";

describe("register", () => {
  beforeEach(() => {
    calls.length = 0;
    env.serverEnv.mockReset();
    env.serverEnv.mockImplementation(() => void calls.push("env"));
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
  });
  afterEach(() => vi.unstubAllEnvs());

  test("in production, checks the server settings before migrating", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await register();
    expect(calls).toEqual(["env", "migrate"]);
  });

  test("in production, missing settings stop startup before any migration", async () => {
    vi.stubEnv("NODE_ENV", "production");
    env.serverEnv.mockImplementation(() => {
      throw new Error("Missing environment variables: GOOGLE_CLIENT_ID");
    });
    await expect(register()).rejects.toThrow("GOOGLE_CLIENT_ID");
    expect(calls).toEqual([]);
  });

  test("in development, only migrates (.env.local is optional there)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await register();
    expect(env.serverEnv).not.toHaveBeenCalled();
    expect(calls).toEqual(["migrate"]);
  });

  test("on the edge runtime, does nothing", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("NODE_ENV", "production");
    await register();
    expect(calls).toEqual([]);
  });
});
