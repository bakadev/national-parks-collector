import { furthestToday, parseVisit } from "@/lib/visits";
import { knownSlug } from "@/server/validate";
import { addVisit, listVisits } from "@/server/visit-repo";
import { asRecord, invalid, json, readJson, requireUser } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  return json({ visits: await listVisits(user.id) });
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
