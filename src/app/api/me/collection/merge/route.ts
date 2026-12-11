import { mergeSignupCollection } from "@/server/collection-repo";
import { asRecord, invalid, json, readJson, requireUser } from "../../_lib";

export const dynamic = "force-dynamic";

const MAX_PARKS = 200;

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const parks = asRecord(asRecord(await readJson(req))?.parks);
  if (!parks || Object.keys(parks).length > MAX_PARKS) return invalid();
  if (!Object.values(parks).every((v) => asRecord(v) !== null)) return invalid();
  // Guest parks join an account only at signup: an existing account is never altered.
  const merged = await mergeSignupCollection(user.id, user.sessionId, parks as Record<string, { collectedAt: string }>);
  return merged ? json(merged) : json({ error: "existing_account" }, 409);
}
