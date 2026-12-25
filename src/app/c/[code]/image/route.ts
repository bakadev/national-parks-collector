import { parseFeature, parseStyle } from "@/lib/share-card";
import { noPicture, pictureResponse } from "@/server/share-picture/response";
import { lookUpShared } from "@/server/share-repo";

export const dynamic = "force-dynamic";

/** The card for a live link, only while it is on. `v` is there to change the address when the picture does. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const shared = await lookUpShared((await params).code);
  if (!shared) return noPicture();
  const query = new URL(req.url).searchParams;
  return pictureResponse(req, {
    parks: shared.parks,
    ordered: true,
    name: shared.name,
    feature: parseFeature(query.get("f")),
    style: parseStyle(query.get("s")),
    size: "card",
  });
}
