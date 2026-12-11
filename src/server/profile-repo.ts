import { eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { user } from "./db/schema";

export async function setDisplayName(userId: string, name: string): Promise<void> {
  await getDb().update(user).set({ name }).where(eq(user.id, userId));
}
