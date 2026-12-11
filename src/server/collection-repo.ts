import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { CollectionData } from "@/lib/collection/types";
import { getDb } from "./db/client";
import { collectedPark, signupMerge } from "./db/schema";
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

/** How long a new account may still merge the guest parks it signed up with. */
const SIGNUP_MERGE_WINDOW = sql`interval '24 hours'`;

/** Gives a just-created account its one-time right to merge guest parks. Idempotent. */
export async function grantSignupMerge(userId: string): Promise<void> {
  await getDb().insert(signupMerge).values({ userId }).onConflictDoNothing();
}

/**
 * Binds an unbound allowance to the user's first session (the one created with the
 * account). Later sessions find it bound already, so only the signup session can merge.
 */
export async function bindSignupMerge(userId: string, sessionId: string): Promise<void> {
  await getDb()
    .update(signupMerge)
    .set({ sessionId })
    .where(and(eq(signupMerge.userId, userId), isNull(signupMerge.sessionId)));
}

/**
 * Folds a guest collection into a brand-new account's (earliest date wins, nothing
 * is removed), using up its signup allowance in the same transaction. Returns null,
 * changing nothing, unless the account holds an allowance bound to this session
 * (the one it signed up in) and under 24 hours old: an existing account is never
 * altered by a guest collection. A merge that fails rolls back with the allowance
 * intact, so a retry in the same session can still succeed.
 */
export async function mergeSignupCollection(
  userId: string,
  sessionId: string,
  parks: Record<string, { collectedAt: string }>,
): Promise<CollectionData | null> {
  const now = new Date();
  const rows = Object.entries(parks)
    .filter(([slug]) => knownSlug(slug))
    .map(([slug, value]) => ({
      userId,
      parkSlug: slug,
      collectedAt: normalizeCollectedAt(value?.collectedAt, now),
    }));
  return getDb().transaction(async (tx) => {
    const allowed = await tx
      .delete(signupMerge)
      .where(
        and(
          eq(signupMerge.userId, userId),
          eq(signupMerge.sessionId, sessionId),
          gt(signupMerge.createdAt, sql`now() - ${SIGNUP_MERGE_WINDOW}`),
        ),
      )
      .returning({ userId: signupMerge.userId });
    if (allowed.length === 0) return null;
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
