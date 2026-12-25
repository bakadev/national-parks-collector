import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CardInput } from "@/lib/share-card";
import { drawCard, settle } from "./render";

export type { CardInput } from "@/lib/share-card";

/** Too many pictures are waiting. The caller should ask again in a moment. */
export class BusyError extends Error {
  constructor() {
    super("Too many share pictures are waiting");
    this.name = "BusyError";
  }
}

/** Raise when the look changes, so message apps see a new picture address. */
const LOOK = 1;
const MOST_KEPT = 40;
const MOST_DRAWING = 2;
const MOST_WAITING = 20;

/** Stands for everything that changes the picture. It goes in the picture's address, so it gives nothing away. */
export function cardKey(input: CardInput): string {
  const { parks, ordered, name, feature, style, size } = settle(input);
  const facts = JSON.stringify([LOOK, ordered ? parks : [...parks].sort(), ordered, name, feature, style, size]);
  return createHash("sha256").update(facts).digest("base64url").slice(0, 12);
}

/** The site's own card, for when there is nothing to draw or a draw fails. */
export const siteCard = () => readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "public/brand/share-card.jpg"));

/**
 * Wraps `draw` with a small memory of recent pictures and a short queue: the server has little
 * memory, so only two are drawn at once. A failed draw gives the site card and isn't remembered.
 */
export function createCardMaker(draw: (input: CardInput) => Promise<Buffer>, fallback: () => Promise<Buffer> = siteCard) {
  // Oldest use first. Pictures on their way are here too, so asking twice draws once.
  const kept = new Map<string, Promise<Buffer>>();
  const waiting: Array<() => void> = [];
  let drawing = 0;

  async function turn(input: CardInput): Promise<Buffer> {
    if (drawing >= MOST_DRAWING) await new Promise<void>((resolve) => waiting.push(resolve));
    else drawing++;
    try {
      return await draw(input);
    } finally {
      // Hand this place straight to the next in line.
      const next = waiting.shift();
      if (next) next();
      else drawing--;
    }
  }

  return async function make(input: CardInput): Promise<Buffer> {
    const key = cardKey(input);
    let picture = kept.get(key);
    if (picture) {
      kept.delete(key);
    } else {
      if (drawing >= MOST_DRAWING && waiting.length >= MOST_WAITING) throw new BusyError();
      picture = turn(input);
    }
    kept.set(key, picture);
    if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value!);
    try {
      return await picture;
    } catch (error) {
      if (kept.get(key) === picture) kept.delete(key);
      // The kind of failure only: a message could hold a name or a park.
      console.error("share picture failed:", error instanceof Error ? error.name : "unknown");
      return fallback();
    }
  };
}

export const shareCard = createCardMaker(drawCard);
