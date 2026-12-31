import { clientAddress, createAtOnceLimit, createRateLimit } from "../request-limits";
import { BusyError, GoneError, shareCard, siteCard, type CardInput } from "./index";

const NOINDEX = { "X-Robots-Tag": "noindex" };

// For every picture address together. At most 22 are drawn or waiting (see ./index), so one address
// can't fill the queue. The Share page asks for about five at a time.
const enter = createAtOnceLimit(8);
const take = createRateLimit({ most: 120, everyMs: 60_000 });

/** No picture here. It says nothing about why. */
export const noPicture = (status = 404) =>
  new Response(null, { status, headers: { ...NOINDEX, "Cache-Control": "no-store" } });

/** Not now: ask again in `seconds`. */
const later = (status: 429 | 503, seconds: number) =>
  new Response(null, { status, headers: { ...NOINDEX, "Cache-Control": "no-store", "Retry-After": String(seconds) } });

/**
 * The drawn picture for `req`, whose place in the queue is given up if the asker leaves. By
 * default nothing may keep it, so turning sharing off takes effect at once. An address that asks
 * for too many gets a 429.
 */
export async function pictureResponse(req: Request, input: CardInput, headers: Record<string, string> = {}): Promise<Response> {
  const address = clientAddress(req);
  const leave = enter(address);
  if (!leave) return later(429, 1);
  try {
    const wait = take(address);
    if (wait > 0) return later(429, wait);
    const jpeg = input.parks.length === 0 ? await siteCard() : await shareCard(input, req.signal);
    return new Response(new Uint8Array(jpeg), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", ...NOINDEX, ...headers },
    });
  } catch (error) {
    if (!(error instanceof BusyError || error instanceof GoneError)) throw error;
    return later(503, 1);
  } finally {
    leave();
  }
}
