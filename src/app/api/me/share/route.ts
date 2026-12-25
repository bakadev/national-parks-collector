import type { ShareShow } from "@/lib/share";
import { getShare, setShareEnabled, setShareShow, startSharing } from "@/server/share-repo";
import { asRecord, invalid, json, readJson, requireUser } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  return json(await getShare(user.id));
}

const SHOW_KEYS = ["name", "map", "milestones", "visits"];

/** A `show` change: at least one known choice, all booleans. */
function readShow(value: unknown): Partial<ShareShow> | null {
  const entries = Object.entries(asRecord(value) ?? {});
  const valid = entries.length > 0 && entries.every(([k, v]) => SHOW_KEYS.includes(k) && typeof v === "boolean");
  return valid ? Object.fromEntries(entries) : null;
}

/** One change at a time: `{ enabled }` (the switch), `{ use: true }` (copied or sent) or `{ show }`. */
export async function PATCH(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = asRecord(await readJson(req));
  if (!body || Object.keys(body).length !== 1) return invalid();
  if (typeof body.enabled === "boolean") return json(await setShareEnabled(user.id, body.enabled));
  if (body.use === true) return json(await startSharing(user.id));
  const show = readShow(body.show);
  return show ? json(await setShareShow(user.id, show)) : invalid();
}
