"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Share, ShareShow } from "@/lib/share";

type Change = { enabled: boolean } | { use: true } | { show: Partial<ShareShow> };
/** Which request failed last: loading the link, turning it on by using it, a switch, or a reset. */
export type ShareFailure = "load" | "use" | "enabled" | "show" | "reset";

async function callShare(path = "/api/me/share", init?: RequestInit): Promise<Share> {
  const res = await fetch(path, { cache: "no-store", ...init });
  if (!res.ok) throw new Error(`share ${res.status}`);
  return (await res.json()) as Share;
}

const change = (body: Change) =>
  callShare(undefined, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

/** The link as people see it: the live share page on this site. */
export const liveSharePath = (code: string) => `/c/${code}`;

/**
 * A signed-in user's live share link: loads it, turns it on or off, replaces it, and saves what
 * its page shows. The show switches change at once and go back if saving fails.
 */
export function useLiveShare() {
  const [share, setShare] = useState<Share | null>(null);
  const [failed, setFailed] = useState<ShareFailure | null>(null);
  const [busy, setBusy] = useState(false);
  // The link just copied or shared had already been reset, in another tab or on another device.
  const [replaced, setReplaced] = useState(false);
  const code = useRef<string | null>(null);
  const last = useRef<{ what: ShareFailure; call: () => Promise<Share> } | null>(null);

  // Only the newest answer about the link itself counts; the switches are kept apart from it.
  const newest = useRef(0);
  const run = useCallback((what: ShareFailure, call: () => Promise<Share>) => {
    const mine = ++newest.current;
    last.current = { what, call };
    setFailed(null);
    setReplaced(false);
    setBusy(true);
    call()
      .then((next) => {
        if (mine !== newest.current) return;
        setReplaced(what === "use" && code.current !== next.code);
        code.current = next.code;
        setShare((prev) => (prev ? { ...next, show: prev.show } : next));
        savedShow.current ??= next.show;
      })
      .catch(() => {
        if (mine === newest.current) setFailed(what);
      })
      .finally(() => {
        if (mine === newest.current) setBusy(false);
      });
  }, []);

  useEffect(() => {
    // Loads the link once on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    run("load", () => callShare());
  }, [run]);

  const retry = useCallback(() => {
    if (last.current) run(last.current.what, last.current.call);
  }, [run]);
  const setEnabled = useCallback((enabled: boolean) => run("enabled", () => change({ enabled })), [run]);
  /** The link is being given out: turns a new link on. One its owner turned off stays off. */
  const use = useCallback(() => run("use", () => change({ use: true })), [run]);
  const reset = useCallback(() => run("reset", () => callShare("/api/me/share/reset", { method: "POST" })), [run]);

  // Saved one after another, so quick taps end on the last one here and on the server.
  const savedShow = useRef<ShareShow | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);
  /** Settles once this change is saved, or has failed. Never rejects: `failed` says so. */
  const setShow = useCallback((show: Partial<ShareShow>): Promise<void> => {
    const put = (next: ShareShow) => setShare((prev) => prev && { ...prev, show: next });
    setShare((prev) => prev && { ...prev, show: { ...prev.show, ...show } });
    setFailed((f) => (f === "show" ? null : f));
    waiting.current++;
    const save = async () => {
      let ok = true;
      try {
        savedShow.current = (await change({ show })).show;
      } catch {
        ok = false;
      }
      waiting.current--;
      if (!ok) setFailed("show");
      if (waiting.current === 0 && savedShow.current) put(savedShow.current);
    };
    // The first starts at once; later ones wait their turn.
    queue.current = waiting.current === 1 ? save() : queue.current.then(save);
    return queue.current;
  }, []);

  return { share, failed, busy, replaced, retry, setEnabled, use, setShow, reset };
}

export type LiveShare = ReturnType<typeof useLiveShare>;

/**
 * Copies `url` to the clipboard, inside the click; when that is blocked, focuses the field with
 * `fieldId` so it can be copied by hand. `copied` is about this exact link.
 */
export function useCopyLink(url: string, fieldId: string) {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
    } catch {
      document.getElementById(fieldId)?.focus();
    }
  }, [url, fieldId]);
  return { copied: copiedUrl === url, copy };
}
