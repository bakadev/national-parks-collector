import { getPark } from "./parks";

/**
 * The one park a guest tapped before being sent to Google, kept in this tab so it can be
 * saved once they're signed in. Nothing else about a guest's wishlist is ever stored.
 */
const KEY = "parks-collector:wishlist-intent";
const LIFETIME_MS = 30 * 60 * 1000;

export function rememberIntent(slug: string, now: Date = new Date()): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ slug, at: now.getTime() }));
  } catch {
    // Storage unavailable: they can tap the park again once signed in.
  }
}

export function clearIntent(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

/** Reads and clears the remembered park. Null when there is none, or it is over 30 minutes old. */
export function takeIntent(now: Date = new Date()): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    clearIntent();
    if (raw === null) return null;
    const { slug, at } = (JSON.parse(raw) ?? {}) as { slug?: unknown; at?: unknown };
    if (typeof slug !== "string" || !getPark(slug) || typeof at !== "number") return null;
    const age = now.getTime() - at;
    return age >= 0 && age <= LIFETIME_MS ? slug : null;
  } catch {
    return null;
  }
}
