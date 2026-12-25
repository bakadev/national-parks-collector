import { furthestToday, parseVisit } from "@/lib/visits";
import { deleteVisit, updateVisit } from "@/server/visit-repo";
import { invalid, json, noContent, readJson, requireUser } from "../../_lib";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const input = parseVisit(await readJson(req), furthestToday());
  if (!input) return invalid();
  const saved = await updateVisit(user.id, (await params).id, input);
  return saved ? json(saved) : json({ error: "not-found" }, 404);
}

/** Answers the same whether or not it was there, so a repeated delete is not an error. */
export async function DELETE(req: Request, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  await deleteVisit(user.id, (await params).id);
  return noContent();
}
