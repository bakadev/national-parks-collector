import { setCollected } from "@/server/collection-repo";
import { knownSlug, normalizeCollectedAt } from "@/server/validate";
import { asRecord, json, noContent, readJson, requireUser } from "../../_lib";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

const notFound = () => json({ error: "not-found" }, 404);

export async function PUT(req: Request, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const { slug } = await params;
  if (!knownSlug(slug)) return notFound();
  // A missing or odd date is not an error: the park is collected as of now.
  const body = asRecord(await readJson(req));
  await setCollected(user.id, slug, normalizeCollectedAt(body?.collectedAt));
  return noContent();
}

export async function DELETE(req: Request, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const { slug } = await params;
  if (!knownSlug(slug)) return notFound();
  await setCollected(user.id, slug, null);
  return noContent();
}
