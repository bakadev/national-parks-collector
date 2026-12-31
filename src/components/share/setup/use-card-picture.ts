"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { shareEnding, type CardSize, type CardStyle, type Feature } from "@/lib/share-card";

/** Where a picture comes from. With a `body` it is asked for by POST, which keeps the body out of addresses. */
export type PictureRequest = { url: string; body?: string };

/** Answers that mean "not yet": parks still being saved (409), too many pictures waiting (503), or too many asked for from here (429). */
const NOT_YET = [409, 429, 503];
const TRIES = 6;
const TRY_EVERY_MS = 500;

/** A short stamp of some text. It only has to change when the text does. */
function stamp(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

/** The signed-in owner's own picture. Its address changes when anything drawn on it does. */
export function ownerPicture(
  feature: Feature,
  style: CardStyle,
  size: CardSize,
  { parks, name }: { parks: readonly string[]; name: string | null },
): PictureRequest {
  const params = new URLSearchParams(shareEnding(feature, style));
  params.set("size", size);
  params.set("n", String(parks.length));
  params.set("k", stamp(`${name ?? ""}\n${parks.join(",")}`));
  return { url: `/api/me/share/image?${params}` };
}

/**
 * Loads a picture as the server draws it. `src` stays on the last picture while the next one
 * loads (`loading`), and a late one never replaces a newer choice. `settleMs` waits for quick
 * changes to stop before asking.
 */
export function useCardPicture(request: PictureRequest | null, settleMs = 120) {
  const url = request?.url ?? null;
  const body = request?.body;
  const key = url === null ? null : `${url}\n${body ?? ""}`;
  const [attempt, setAttempt] = useState(0);
  const [picture, setPicture] = useState<{ key: string; src: string } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (url === null || key === null) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const load = async (tries: number) => {
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          ...(body !== undefined && { method: "POST", headers: { "content-type": "application/json" }, body }),
        });
        if (controller.signal.aborted) return;
        if (NOT_YET.includes(res.status) && tries < TRIES) {
          timer = setTimeout(() => void load(tries + 1), TRY_EVERY_MS);
          return;
        }
        if (!res.ok) throw new Error(`picture ${res.status}`);
        const blob = await res.blob();
        if (!controller.signal.aborted) setPicture({ key, src: URL.createObjectURL(blob) });
      } catch {
        if (!controller.signal.aborted) setFailedKey(key);
      }
    };
    timer = setTimeout(() => void load(0), asked.current ? settleMs : 0);
    asked.current = true;
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [url, body, key, attempt, settleMs]);

  const src = picture?.src ?? null;
  useEffect(() => {
    if (src) return () => URL.revokeObjectURL(src);
  }, [src]);

  const retry = useCallback(() => {
    setFailedKey(null);
    setAttempt((n) => n + 1);
  }, []);

  const failed = key !== null && failedKey === key;
  return { src: failed ? null : src, loading: !failed && picture?.key !== key, failed, retry };
}
