// @vitest-environment node
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runMigrations } from "./migrate";

describe("runMigrations", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("resolves on an already-migrated database", async () => {
    vi.stubEnv("MIGRATIONS_DIR", path.join(process.cwd(), "drizzle"));
    await expect(runMigrations()).resolves.toBeUndefined();
    await expect(runMigrations()).resolves.toBeUndefined();
  });
});
