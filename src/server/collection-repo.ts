import { and, eq, sql } from "drizzle-orm";
import type { CollectionData } from "@/lib/collection/types";
import { getDb } from "./db/client";
import { collectedPark } from "./db/schema";
import { knownSlug, normalizeCollectedAt } from "./validate";

type Db = Pick<ReturnType<typeof getDb>, "select">;

async function read(db: Db, userId: string): Promise<CollectionData> {
  const rows = await db
    .select({ slug: collectedPark.parkSlug, collectedAt: collectedPark.collectedAt })
    .from(collectedPark)
    .where(eq(collectedPark.userId, userId));
  const parks: CollectionData["parks"] = {};
  for (const row of rows) {
    if (knownSlug(row.slug)) parks[row.slug] = { collectedAt: row.collectedAt.toISOString() };
  }
  return { version: 1, parks };
}

export function getCollection(userId: string): Promise<CollectionData> {
  return read(getDb(), userId);
}

/** Collects a park (keeping an existing date) or, with null, removes it. */
export async function setCollected(userId: string, slug: string, collectedAt: Date | null): Promise<void> {
  const db = getDb();
  if (collectedAt === null) {
    await db.delete(collectedPark).where(and(eq(collectedPark.userId, userId), eq(collectedPark.parkSlug, slug)));
    return;
  }
  await db.insert(collectedPark).values({ userId, parkSlug: slug, collectedAt }).onConflictDoNothing();
}

/** Folds a guest collection into the account's: earliest date wins, nothing is removed. */
export async function mergeCollection(
  userId: string,
  parks: Record<string, { collectedAt: string }>,
): Promise<CollectionData> {
  const now = new Date();
  const rows = Object.entries(parks)
    .filter(([slug]) => knownSlug(slug))
    .map(([slug, value]) => ({
      userId,
      parkSlug: slug,
      collectedAt: normalizeCollectedAt(value?.collectedAt, now),
    }));
  return getDb().transaction(async (tx) => {
    if (rows.length > 0) {
      await tx
        .insert(collectedPark)
        .values(rows)
        .onConflictDoUpdate({
          target: [collectedPark.userId, collectedPark.parkSlug],
          set: { collectedAt: sql`least(${collectedPark.collectedAt}, excluded.collected_at)` },
        });
    }
    return read(tx, userId);
  });
}
