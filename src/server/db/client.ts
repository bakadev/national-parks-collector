import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

let db: NodePgDatabase<typeof schema> | undefined;

/** The app's database, created on first use from DATABASE_URL. */
export function getDb(): NodePgDatabase<typeof schema> {
  if (!db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    const pool = new Pool({ connectionString: url });
    // An idle client error must not crash the process or leak the connection string.
    pool.on("error", (err) => console.error("Postgres pool error:", err.message));
    db = drizzle({ client: pool, schema });
  }
  return db;
}
