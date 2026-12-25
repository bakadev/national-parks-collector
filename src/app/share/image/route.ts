import { cleanShareName, decodeShare } from "@/lib/share";
import { guestCard } from "@/lib/share-card";
import { noPicture, pictureResponse } from "@/server/share-picture/response";

export const dynamic = "force-dynamic";

/** The card for a guest's link. The link holds everything in it. */
export async function GET(req: Request) {
  const query = new URL(req.url).searchParams;
  const parks = decodeShare(query.get("c"));
  if (!parks || parks.length === 0) return noPicture();
  return pictureResponse(req, guestCard(parks, cleanShareName(query.get("n"))));
}
