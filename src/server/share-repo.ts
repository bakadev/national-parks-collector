import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { CollectionData } from "@/lib/collection/types";
import { getCollection } from "./collection-repo";
import { getDb } from "./db/client";
import { shareLink, user } from "./db/schema";

export type Share = { code: string; enabled: boolean };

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
  const [row] = await getDb()
    .select({ code: shareLink.code, enabled: shareLink.enabled })
    .from(shareLink)
    .where(eq(shareLink.userId, userId));
  return row;
}

/** The user's share link, created on first use. */
export async function getShare(userId: string): Promise<Share> {
  const existing = await find(userId);
  if (existing) return existing;
  return withNewCode(async (code) => {
    // A concurrent first call may insert the row; do nothing then and read theirs.
    await getDb().insert(shareLink).values({ userId, code }).onConflictDoNothing({ target: shareLink.userId });
    return (await find(userId))!;
  });
}

export async function setShareEnabled(userId: string, enabled: boolean): Promise<Share> {
  await getShare(userId);
  await getDb().update(shareLink).set({ enabled }).where(eq(shareLink.userId, userId));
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

/** A shared collection by code: the owner's name and parks, never anything else. */
export async function findShared(code: string): Promise<{ name: string; data: CollectionData } | null> {
  if (typeof code !== "string" || !CODE_FORMAT.test(code)) return null;
  const [row] = await getDb()
    .select({ userId: shareLink.userId, name: user.name })
    .from(shareLink)
    .innerJoin(user, eq(user.id, shareLink.userId))
    .where(and(eq(shareLink.code, code), eq(shareLink.enabled, true)))
    .limit(1);
  if (!row) return null;
  return { name: row.name, data: await getCollection(row.userId) };
}
