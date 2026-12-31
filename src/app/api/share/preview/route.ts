import { cleanShareName } from "@/lib/share";
import { guestCard } from "@/lib/share-card";
import { noPicture, pictureResponse } from "@/server/share-picture/response";
import { knownSlug } from "@/server/validate";
import { asRecord, isCrossSite, readJson } from "../../me/_lib";

export const dynamic = "force-dynamic";

const MOST_BYTES = 4096;

/**
 * A guest's own preview: the card their link will have. The parks and name come in the body, so
 * they stay out of addresses and logs, and nothing here stores or logs them (see /privacy).
 */
export async function POST(req: Request) {
  if (isCrossSite(req)) return noPicture(403);
  const body = asRecord(await readJson(req, MOST_BYTES));
  const parks = body?.parks;
  const name = body?.name;
  if (!Array.isArray(parks) || parks.length === 0 || !parks.every(knownSlug) || typeof name !== "string") {
    return noPicture(400);
  }
  return pictureResponse(req, guestCard([...new Set(parks)], cleanShareName(name)));
}
