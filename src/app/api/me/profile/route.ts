import { setDisplayName } from "@/server/profile-repo";
import { cleanDisplayName } from "@/server/validate";
import { asRecord, invalid, json, readJson, requireUser } from "../_lib";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const name = cleanDisplayName(asRecord(await readJson(req))?.name);
  if (name === null) return invalid();
  await setDisplayName(user.id, name);
  return json({ name });
}
