import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { withWishlist, type CollectionData } from "@/lib/collection/types";
import { getDb } from "./db/client";
import { collectedPark, signupMerge, visit, wishlistedPark } from "./db/schema";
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

/** The collection plus the private wishlist, for the account's own eyes only. */
async function readAccount(db: Db, userId: string): Promise<CollectionData> {
  const data = await read(db, userId);
  const rows = await db
    .select({ slug: wishlistedPark.parkSlug, addedAt: wishlistedPark.addedAt })
    .from(wishlistedPark)
    .where(eq(wishlistedPark.userId, userId));
  const wishlist: NonNullable<CollectionData["wishlist"]> = {};
  for (const row of rows) {
    // Two devices can save at once and leave a row for a collected park: collected wins.
    if (knownSlug(row.slug) && !(row.slug in data.parks)) wishlist[row.slug] = { addedAt: row.addedAt.toISOString() };
  }
  return withWishlist(data.parks, wishlist);
}

/** Collected parks only. Shared pages read this, so it must never include the wishlist. */
export function getCollection(userId: string): Promise<CollectionData> {
  return read(getDb(), userId);
}

export function getAccountCollection(userId: string): Promise<CollectionData> {
  return readAccount(getDb(), userId);
}

const wish = (userId: string, slug: string) => and(eq(wishlistedPark.userId, userId), eq(wishlistedPark.parkSlug, slug));

/** Collects a park, keeping an existing date, and takes it off the wishlist. */
export async function setCollected(userId: string, slug: string, collectedAt: Date): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx.insert(collectedPark).values({ userId, parkSlug: slug, collectedAt }).onConflictDoNothing();
    await tx.delete(wishlistedPark).where(wish(userId, slug));
  });
}

/**
 * Un-collects a park, and its visits with it, but only when the person was told about at least as many as
 * there are: a tab or device that is out of date must not delete visits it never mentioned.
 */
export async function removePark(
  userId: string,
  slug: string,
  visitsSeen: number,
): Promise<{ removed: true } | { removed: false; visits: number }> {
  return getDb().transaction(async (tx) => {
    // Locked first (as adding a visit does), so none can be added between the count and the delete.
    await lockCollected(tx, userId, slug);
    const visits = await tx.$count(visit, and(eq(visit.userId, userId), eq(visit.parkSlug, slug)));
    if (visits > visitsSeen) return { removed: false, visits };
    await tx.delete(collectedPark).where(and(eq(collectedPark.userId, userId), eq(collectedPark.parkSlug, slug)));
    // A wishlist save from another device can land beside a collect; un-collecting must not bring it back.
    await tx.delete(wishlistedPark).where(wish(userId, slug));
    return { removed: true };
  });
}

/** Holds the collected park until the transaction ends, so its visits can be counted and changed safely. False when it isn't collected. */
export async function lockCollected(tx: Db, userId: string, slug: string): Promise<boolean> {
  const rows = await tx
    .select({ slug: collectedPark.parkSlug })
    .from(collectedPark)
    .where(and(eq(collectedPark.userId, userId), eq(collectedPark.parkSlug, slug)))
    .for("update");
  return rows.length > 0;
}

/** Adds a park to the wishlist (keeping an existing date; a collected park is ignored) or, with null, removes it. */
export async function setWishlisted(userId: string, slug: string, addedAt: Date | null): Promise<void> {
  const db = getDb();
  if (addedAt === null) {
    await db
      .delete(wishlistedPark)
      .where(and(eq(wishlistedPark.userId, userId), eq(wishlistedPark.parkSlug, slug)));
    return;
  }
  const [collected] = await db
    .select({ slug: collectedPark.parkSlug })
    .from(collectedPark)
    .where(and(eq(collectedPark.userId, userId), eq(collectedPark.parkSlug, slug)));
  if (collected) return;
  await db.insert(wishlistedPark).values({ userId, parkSlug: slug, addedAt }).onConflictDoNothing();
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
      await tx.delete(wishlistedPark).where(
        and(
          eq(wishlistedPark.userId, userId),
          inArray(
            wishlistedPark.parkSlug,
            rows.map((r) => r.parkSlug),
          ),
        ),
      );
    }
    return readAccount(tx, userId);
  });
}
