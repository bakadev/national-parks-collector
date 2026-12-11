import { resetShare } from "@/server/share-repo";
import { json, requireUser } from "../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  return json(await resetShare(user.id));
}
