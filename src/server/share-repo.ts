import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { cleanShareName, parksInOrder, type Share, type ShareShow } from "@/lib/share";
import { sharedVisits, type SharedParkVisits } from "@/lib/shared-visits";
import { getCollection } from "./collection-repo";
import { getDb } from "./db/client";
import { shareLink, user } from "./db/schema";
import { listVisits } from "./visit-repo";

/** All a recipient ever receives: no collected times, wishlist, private notes, exact visit days, or name its owner has hidden. */
export type SharedView = {
  name: string | null;
  /** Collected first to last. */
  parks: string[];
  show: { map: boolean; milestones: boolean };
  /** Only what the owner chose to show; none by default. */
  visits: SharedParkVisits[];
};

const CODE_FORMAT = /^[A-Za-z0-9_-]{10}$/;
const MAX_ATTEMPTS = 5;

function newCode(): string {
  return randomBytes(8).toString("base64url").slice(0, 10);
}

function isUniqueViolation(error: unknown): boolean {
  // Drizzle wraps driver errors; the pg error may be on `cause`.
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** Runs `write` with a fresh code, retrying when the code collides with another user's. */
async function withNewCode(write: (code: string) => Promise<Share>): Promise<Share> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await write(newCode());
    } catch (error) {
      if (!isUniqueViolation(error) || attempt >= MAX_ATTEMPTS) throw error;
    }
  }
}

async function find(userId: string): Promise<Share | undefined> {
  const [row] = await getDb().select().from(shareLink).where(eq(shareLink.userId, userId));
  if (!row) return undefined;
  return {
    code: row.code,
    state: row.enabled ? "on" : row.used ? "off" : "new",
    show: { name: row.showName, map: row.showMap, milestones: row.showMilestones, visits: row.showVisits },
  };
}

/** The user's share link. The first call creates it, unused, so it can be copied in the same tap that turns it on. */
export async function getShare(userId: string): Promise<Share> {
  const existing = await find(userId);
  if (existing) return existing;
  return withNewCode(async (code) => {
    // A concurrent first call may insert the row; do nothing then and read theirs.
    await getDb().insert(shareLink).values({ userId, code }).onConflictDoNothing({ target: shareLink.userId });
    return (await find(userId))!;
  });
}

/** Whether visit counts and dates are on the shared page. Unlike `getShare`, never creates a link. */
export async function showsVisits(userId: string): Promise<boolean> {
  return (await find(userId))?.show.visits ?? false;
}

/** The owner's own switch. */
export async function setShareEnabled(userId: string, enabled: boolean): Promise<Share> {
  await getShare(userId);
  await getDb().update(shareLink).set({ enabled, used: true }).where(eq(shareLink.userId, userId));
  return (await find(userId))!;
}

/**
 * Turns on a link that has never been used, as it is copied or sent. One its owner turned off
 * stays off, even when a page that hasn't heard yet asks.
 */
export async function startSharing(userId: string): Promise<Share> {
  await getShare(userId);
  await getDb()
    .update(shareLink)
    .set({ enabled: true, used: true })
    .where(and(eq(shareLink.userId, userId), eq(shareLink.used, false)));
  return (await find(userId))!;
}

/** Changes what the shared page shows. Choices left out keep their value. */
export async function setShareShow(userId: string, show: Partial<ShareShow>): Promise<Share> {
  await getShare(userId);
  await getDb()
    .update(shareLink)
    .set({ showName: show.name, showMap: show.map, showMilestones: show.milestones, showVisits: show.visits })
    .where(eq(shareLink.userId, userId));
  return (await find(userId))!;
}

/** Issues a new code, which stops the old link working. */
export async function resetShare(userId: string): Promise<Share> {
  await getShare(userId);
  return withNewCode(async (code) => {
    await getDb().update(shareLink).set({ code }).where(eq(shareLink.userId, userId));
    return (await find(userId))!;
  });
}

/** What a link shows, or null when it doesn't exist or isn't on. */
export async function findShared(code: string): Promise<SharedView | null> {
  if (typeof code !== "string" || !CODE_FORMAT.test(code)) return null;
  const [row] = await getDb()
    .select({
      userId: shareLink.userId,
      name: user.name,
      showName: shareLink.showName,
      map: shareLink.showMap,
      milestones: shareLink.showMilestones,
      showVisits: shareLink.showVisits,
    })
    .from(shareLink)
    .innerJoin(user, eq(user.id, shareLink.userId))
    .where(and(eq(shareLink.code, code), eq(shareLink.enabled, true)))
    .limit(1);
  if (!row) return null;
  const [collection, visits] = await Promise.all([getCollection(row.userId), listVisits(row.userId)]);
  return {
    name: (row.showName && cleanShareName(row.name)) || null,
    parks: parksInOrder(collection),
    show: { map: row.map, milestones: row.milestones },
    visits: sharedVisits(visits, row.showVisits),
  };
}

/** `findShared` for a code as it appears in an address. Anything that isn't a live code is null, never an error. */
export async function lookUpShared(code: string): Promise<SharedView | null> {
  try {
    return await findShared(decodeURIComponent(code));
  } catch (error) {
    if (error instanceof URIError) return null;
    throw error;
  }
}
