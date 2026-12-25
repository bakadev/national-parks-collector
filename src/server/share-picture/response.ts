import { BusyError, shareCard, siteCard, type CardInput } from "./index";

const NOINDEX = { "X-Robots-Tag": "noindex" };

/** No picture here. It says nothing about why. */
export const noPicture = (status = 404) =>
  new Response(null, { status, headers: { ...NOINDEX, "Cache-Control": "no-store" } });

/** The drawn picture. By default nothing may keep it, so turning sharing off takes effect at once. */
export async function pictureResponse(input: CardInput, headers: Record<string, string> = {}): Promise<Response> {
  try {
    const jpeg = input.parks.length === 0 ? await siteCard() : await shareCard(input);
    return new Response(new Uint8Array(jpeg), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", ...NOINDEX, ...headers },
    });
  } catch (error) {
    if (!(error instanceof BusyError)) throw error;
    return new Response(null, { status: 503, headers: { ...NOINDEX, "Cache-Control": "no-store", "Retry-After": "1" } });
  }
}
