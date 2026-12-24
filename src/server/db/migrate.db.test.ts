// @vitest-environment node
import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { testDb } from "@/test/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runMigrations } from "./migrate";

describe("runMigrations", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("resolves on an already-migrated database", async () => {
    vi.stubEnv("MIGRATIONS_DIR", path.join(process.cwd(), "drizzle"));
    await expect(runMigrations()).resolves.toBeUndefined();
    await expect(runMigrations()).resolves.toBeUndefined();
  });

  it("the share migration leaves links already sent on, and links turned off off", async () => {
    const file = readdirSync("drizzle").find((f) => f.startsWith("0004_"))!;
    const statements = readFileSync(path.join("drizzle", file), "utf8").split("--> statement-breakpoint");
    await testDb().transaction(async (tx) => {
      // A temporary table shadows the real one, with the columns it had before.
      await tx.execute(sql`create temp table share_link (user_id text primary key, code text not null unique,
        enabled boolean not null default true, created_at timestamptz not null default now()) on commit drop`);
      await tx.execute(sql`insert into share_link (user_id, code, enabled) values ('a', 'a', true), ('b', 'b', false)`);
      for (const statement of statements) await tx.execute(sql.raw(statement));
      await tx.execute(sql`insert into share_link (user_id, code) values ('c', 'c')`);
      const { rows } = await tx.execute(sql`select user_id, enabled, used, show_name from share_link order by user_id`);
      expect(rows).toEqual([
        { user_id: "a", enabled: true, used: true, show_name: true },
        { user_id: "b", enabled: false, used: true, show_name: true },
        { user_id: "c", enabled: false, used: false, show_name: true },
      ]);
    });
  });
});
