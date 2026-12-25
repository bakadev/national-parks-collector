import { cleanShareName, parksInOrder } from "@/lib/share";
import { CARD_SIZES, earnedFeature, featureName, parseFeature, parseStyle, type CardSize } from "@/lib/share-card";
import { getCollection } from "@/server/collection-repo";
import { noPicture, pictureResponse } from "@/server/share-picture/response";
import { getShare } from "@/server/share-repo";
import { requireUser } from "../../_lib";

export const dynamic = "force-dynamic";

const isSize = (size: string | null): size is CardSize => size !== null && Object.hasOwn(CARD_SIZES, size);

/**
 * The owner's own picture, whether or not sharing is on: the preview, and downloads.
 * `n` is how many parks the browser has. Until they are all saved here the answer is 409, so a
 * preview never shows less than the person sees. `k` only changes the address.
 */
export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const query = new URL(req.url).searchParams;
  const [share, collection] = await Promise.all([getShare(user.id), getCollection(user.id)]);
  const parks = parksInOrder(collection);
  const n = query.get("n");
  if (n !== null && Number(n) !== parks.length) return noPicture(409);
  if (parks.length === 0) return noPicture();

  const feature = earnedFeature(parseFeature(query.get("f")), parks);
  const size = query.get("size");
  const headers: Record<string, string> = { "Cache-Control": "private, max-age=300" };
  if (query.get("download") === "1") {
    headers["Content-Disposition"] = `attachment; filename="${featureName(feature)}-national-parks.jpg"`;
  }
  return pictureResponse(
    req,
    {
      parks,
      ordered: true,
      name: (share.show.name && cleanShareName(user.name)) || null,
      feature,
      style: parseStyle(query.get("s")),
      size: isSize(size) ? size : "card",
    },
    headers,
  );
}
