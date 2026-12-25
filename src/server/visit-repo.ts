import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { sortVisits, VISITS_PER_PARK, type Visit, type VisitInput } from "@/lib/visits";
import { lockCollected } from "./collection-repo";
import { getDb } from "./db/client";
import { visit } from "./db/schema";
import { knownSlug } from "./validate";

const columns = { id: visit.id, year: visit.year, month: visit.month, day: visit.day, note: visit.note, public: visit.public };
const own = (userId: string, id: string) => and(eq(visit.userId, userId), eq(visit.id, id));

/** Database errors quote what was being saved, and errors are logged: pass on only the code. */
async function withoutDetails<T>(save: Promise<T>): Promise<T> {
  try {
    return await save;
  } catch (error) {
    const { code, cause } = error as { code?: string; cause?: { code?: string } };
    throw new Error(`Couldn’t save a visit (${cause?.code ?? code ?? "unknown"})`);
  }
}

/** Every visit, by park, newest first. For the account's own eyes only. */
export async function listVisits(userId: string): Promise<Record<string, Visit[]>> {
  const rows = await getDb()
    .select({ slug: visit.parkSlug, ...columns })
    .from(visit)
    .where(eq(visit.userId, userId))
    .orderBy(asc(visit.createdAt), asc(visit.id));
  const byPark: Record<string, Visit[]> = {};
  for (const { slug, ...row } of rows) if (knownSlug(slug)) (byPark[slug] ??= []).push(row);
  return Object.fromEntries(Object.entries(byPark).map(([slug, visits]) => [slug, sortVisits(visits)]));
}

export async function addVisit(userId: string, slug: string, input: VisitInput): Promise<Visit | "not-collected" | "full"> {
  return withoutDetails(getDb().transaction(async (tx) => {
    // The lock also makes two saves take turns, so together they can't pass the limit.
    if (!(await lockCollected(tx, userId, slug))) return "not-collected";
    const count = await tx.$count(visit, and(eq(visit.userId, userId), eq(visit.parkSlug, slug)));
    if (count >= VISITS_PER_PARK) return "full";
    const [saved] = await tx
      .insert(visit)
      .values({ id: randomUUID(), userId, parkSlug: slug, ...input, public: input.public === true })
      .returning(columns);
    return saved;
  }));
}

/** The changed visit, or null when this person has no such visit. */
export async function updateVisit(userId: string, id: string, input: VisitInput): Promise<Visit | null> {
  const { public: choice, ...rest } = input;
  const [saved] = await withoutDetails(
    getDb()
      .update(visit)
      .set({ ...rest, public: choice === "keep" ? undefined : choice, updatedAt: new Date() })
      .where(own(userId, id))
      .returning(columns)
      .execute(),
  );
  return saved ?? null;
}

export async function deleteVisit(userId: string, id: string): Promise<void> {
  await getDb().delete(visit).where(own(userId, id));
}
