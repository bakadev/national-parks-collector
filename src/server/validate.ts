import { getPark } from "@/lib/parks";
import { SHARE_NAME_MAX } from "@/lib/share";

/** True for the slug of a real national park. */
export function knownSlug(slug: unknown): slug is string {
  return typeof slug === "string" && getPark(slug) !== undefined;
}

/** A usable collection date: invalid becomes now, and so does anything in the future. */
export function normalizeCollectedAt(value: unknown, now: Date = new Date()): Date {
  if (typeof value !== "string") return now;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.getTime() > now.getTime()) return now;
  return date;
}

/** A trimmed display name, or null when it is empty, too long or not a string. */
export function cleanDisplayName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (name === "" || [...name].length > SHARE_NAME_MAX) return null;
  return name;
}
