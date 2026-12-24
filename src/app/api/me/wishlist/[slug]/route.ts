import { setWishlisted } from "@/server/collection-repo";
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
  // An odd or missing date inside a valid body is not an error: added as of now.
  await setWishlisted(user.id, slug, normalizeCollectedAt(body.addedAt));
  return noContent();
}

export async function DELETE(req: Request, { params }: Ctx) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const { slug } = await params;
  if (!knownSlug(slug)) return notFound();
  await setWishlisted(user.id, slug, null);
  return noContent();
}
