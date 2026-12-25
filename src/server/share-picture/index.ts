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

/** Everyone who asked for this picture left before its turn came. */
export class GoneError extends Error {
  constructor() {
    super("Nobody is waiting for this share picture");
    this.name = "GoneError";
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

/** A picture drawn or on its way, how many people are waiting for it, and how to leave the queue. */
type Kept = { jpeg: Promise<Buffer>; wanted: number; leave(): boolean };

/**
 * Wraps `draw` with a small memory of recent pictures and a short queue: the server has little
 * memory, so only two are drawn at once. A failed draw gives the site card and isn't remembered.
 * A picture still queued when everyone who asked has gone (their `signal`) gives up its place.
 */
export function createCardMaker(draw: (input: CardInput) => Promise<Buffer>, fallback: () => Promise<Buffer> = siteCard) {
  // Oldest use first. Pictures on their way are here too, so asking twice draws once.
  const kept = new Map<string, Kept>();
  const waiting: Array<() => void> = [];
  let drawing = 0;

  /** Waits for a turn. The returned function gives the place up, and says whether there was one to give. */
  function queue(): { turn: Promise<void>; leave(): boolean } {
    if (drawing < MOST_DRAWING) {
      drawing++;
      return { turn: Promise.resolve(), leave: () => false };
    }
    let go!: () => void;
    let stop!: (error: Error) => void;
    const turn = new Promise<void>((resolve, reject) => {
      go = resolve;
      stop = reject;
    });
    waiting.push(go);
    const leave = () => {
      const place = waiting.indexOf(go);
      if (place < 0) return false;
      waiting.splice(place, 1);
      stop(new GoneError());
      return true;
    };
    return { turn, leave };
  }

  async function drawIn(turn: Promise<void>, input: CardInput): Promise<Buffer> {
    await turn;
    try {
      return await draw(input);
    } finally {
      // Hand this place straight to the next in line.
      const next = waiting.shift();
      if (next) next();
      else drawing--;
    }
  }

  return async function make(input: CardInput, signal?: AbortSignal): Promise<Buffer> {
    const key = cardKey(input);
    let picture = kept.get(key);
    if (picture) {
      kept.delete(key);
    } else {
      if (signal?.aborted) throw new GoneError();
      if (drawing >= MOST_DRAWING && waiting.length >= MOST_WAITING) throw new BusyError();
      const { turn, leave } = queue();
      picture = { jpeg: drawIn(turn, input), wanted: 0, leave };
    }
    const mine = picture;
    mine.wanted++;
    kept.set(key, mine);
    if (kept.size > MOST_KEPT) kept.delete(kept.keys().next().value!);
    const gone = () => {
      if (--mine.wanted === 0 && mine.leave() && kept.get(key) === mine) kept.delete(key);
    };
    if (signal?.aborted) gone();
    else signal?.addEventListener("abort", gone, { once: true });
    try {
      return await mine.jpeg;
    } catch (error) {
      if (error instanceof GoneError) throw error;
      if (kept.get(key) === mine) kept.delete(key);
      // The kind of failure only: a message could hold a name or a park.
      console.error("share picture failed:", error instanceof Error ? error.name : "unknown");
      return fallback();
    } finally {
      signal?.removeEventListener("abort", gone);
    }
  };
}

export const shareCard = createCardMaker(drawCard);
