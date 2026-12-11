import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDb } from "./client";

/** Applies pending migrations. Throws on failure so the server does not start. */
export async function runMigrations(): Promise<void> {
  const migrationsFolder =
    process.env.MIGRATIONS_DIR ?? path.join(process.cwd(), "drizzle");
  await migrate(getDb(), { migrationsFolder });
}
