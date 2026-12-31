import { getIP } from "better-auth/api";

/**
 * How to read the visitor's address, for Better Auth and for the limits here. Nginx Proxy Manager
 * adds the address it was called from to the end of `x-forwarded-for`, after anything the visitor
 * sent, and never adds its own. So the last entry is the visitor. Listing a proxy (here only this
 * machine) is what makes Better Auth read the list from the end. Don't add private ranges: if the
 * last entry were one, the visitor's own made-up entry before it would be believed.
 */
export const ipAddress = { trustedProxies: ["127.0.0.1", "::1"] };

/** The visitor's address (an IPv6 one's whole /64 network). Everyone without a usable one shares one name. */
export function clientAddress(req: Request): string {
  return getIP(req, { advanced: { ipAddress } }) ?? "unknown";
}

type RateLimit = { most: number; everyMs: number; mostKept?: number };

/**
 * Lets each address do something `most` times every `everyMs`. The returned function counts one and
 * gives 0, or the seconds to wait. Kept in memory: the site runs as one process.
 */
export function createRateLimit({ most, everyMs, mostKept = 10_000 }: RateLimit) {
  // Oldest start first, so the oldest is what gets dropped when there are too many.
  const counts = new Map<string, { count: number; ends: number }>();
  return function take(address: string): number {
    const now = Date.now();
    const current = counts.get(address);
    if (current && now < current.ends) {
      if (current.count >= most) return Math.ceil((current.ends - now) / 1000);
      current.count++;
      return 0;
    }
    counts.delete(address);
    if (counts.size >= mostKept) counts.delete(counts.keys().next().value!);
    counts.set(address, { count: 1, ends: now + everyMs });
    return 0;
  };
}

/** Lets each address have `most` things going at once. Gives a function that ends one, or null when it has no room. */
export function createAtOnceLimit(most: number) {
  const going = new Map<string, number>();
  return function enter(address: string): (() => void) | null {
    const count = going.get(address) ?? 0;
    if (count >= most) return null;
    going.set(address, count + 1);
    let left = false;
    return () => {
      if (left) return;
      left = true;
      const now = going.get(address)! - 1;
      if (now === 0) going.delete(address);
      else going.set(address, now);
    };
  };
}
