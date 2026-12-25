import { cleanShareName } from "@/lib/share";
import { guestCard } from "@/lib/share-card";
import { noPicture, pictureResponse } from "@/server/share-picture/response";
import { knownSlug } from "@/server/validate";
import { asRecord, isCrossSite } from "../../me/_lib";

export const dynamic = "force-dynamic";

const MOST_BYTES = 4096;

/** The body as JSON, or null when it is too long or isn't JSON. Stops reading once it is too long. */
async function readSmallJson(req: Request): Promise<unknown> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length;
    if (size > MOST_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

/**
 * A guest's own preview: the card their link will have. The parks and name come in the body, so
 * they stay out of addresses and logs, and nothing here stores or logs them (see /privacy).
 */
export async function POST(req: Request) {
  if (isCrossSite(req)) return noPicture(403);
  const body = asRecord(await readSmallJson(req));
  const parks = body?.parks;
  const name = body?.name;
  if (!Array.isArray(parks) || parks.length === 0 || !parks.every(knownSlug) || typeof name !== "string") {
    return noPicture(400);
  }
  return pictureResponse(req, guestCard([...new Set(parks)], cleanShareName(name)));
}
