import { furthestToday, parseVisit } from "@/lib/visits";
import { showsVisits } from "@/server/share-repo";
import { knownSlug } from "@/server/validate";
import { addVisit, listVisits } from "@/server/visit-repo";
import { asRecord, invalid, json, readJson, requireUser } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const [visits, shown] = await Promise.all([listVisits(user.id), showsVisits(user.id)]);
  return json({ visits, shown });
}

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = asRecord(await readJson(req));
  const input = parseVisit(body, furthestToday());
  if (!input || !knownSlug(body?.park)) return invalid();
  const saved = await addVisit(user.id, body.park, input);
  return typeof saved === "string" ? json({ error: saved }, 409) : json(saved, 201);
}
