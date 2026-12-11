import { getShare, setShareEnabled } from "@/server/share-repo";
import { asRecord, invalid, json, readJson, requireUser } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  return json(await getShare(user.id));
}

export async function PATCH(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const enabled = asRecord(await readJson(req))?.enabled;
  if (typeof enabled !== "boolean") return invalid();
  return json(await setShareEnabled(user.id, enabled));
}
