import { setCollected } from "@/server/collection-repo";
import { knownSlug, normalizeCollectedAt } from "@/server/validate";
import { asRecord, invalid, json, noContent, readJson, requireUser } from "../../_lib";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ slug: string }> };

const notFound = () => json({ error: "not-found" }, 404);

export async function PUT(req: Request, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const { slug } = await params;
  if (!knownSlug(slug)) return notFound();
  const body = asRecord(await readJson(req));
  if (!body) return invalid();
  // An odd or missing date inside a valid body is not an error: collected as of now.
  await setCollected(user.id, slug, normalizeCollectedAt(body.collectedAt));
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
