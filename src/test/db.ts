import { randomUUID } from "node:crypto";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import * as schema from "@/server/db/schema";

let db: NodePgDatabase<typeof schema> | undefined;

/** Drizzle handle on the test database (TEST_DATABASE_URL). */
export function testDb(): NodePgDatabase<typeof schema> {
  if (!db) {
    const url = process.env.TEST_DATABASE_URL;
    if (!url) {
      throw new Error(
        "TEST_DATABASE_URL is not set. Run: docker compose up -d db",
      );
    }
    db = drizzle({ client: new Pool({ connectionString: url }), schema });
  }
  return db;
}

/** Empties every table; call in beforeEach. */
export async function resetDb(): Promise<void> {
  await testDb().execute(sql`truncate table "user" cascade`);
}

export async function createTestUser(
  overrides: { name?: string; email?: string } = {},
): Promise<{ id: string }> {
  const id = randomUUID();
  await testDb()
    .insert(schema.user)
    .values({
      id,
      name: overrides.name ?? "Test User",
      email: overrides.email ?? `${id}@example.test`,
    });
  return { id };
}
