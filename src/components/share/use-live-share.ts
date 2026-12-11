"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type LiveShare = { code: string; enabled: boolean };

const jsonHeaders = { "content-type": "application/json" };

async function callShare(path: string, init?: RequestInit): Promise<LiveShare> {
  const res = await fetch(path, { cache: "no-store", ...init });
  if (!res.ok) throw new Error(`share ${res.status}`);
  return (await res.json()) as LiveShare;
}

/** The link as people see it: the live share page on this site. */
export const liveSharePath = (code: string) => `/c/${code}`;

/** A signed-in user's live share link: loads it, and turns it on or off or replaces it. */
export function useLiveShare() {
  const [share, setShare] = useState<LiveShare | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const last = useRef<{ path: string; init?: RequestInit }>({ path: "/api/me/share" });

  const run = useCallback((path = "/api/me/share", init?: RequestInit) => {
    last.current = { path, init };
    setFailed(false);
    setBusy(true);
    callShare(path, init)
      .then(setShare)
      .catch(() => setFailed(true))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    // Loads the link once on mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    run();
  }, [run]);

  const retry = useCallback(() => run(last.current.path, last.current.init), [run]);
  const setEnabled = useCallback(
    (enabled: boolean) =>
      run("/api/me/share", { method: "PATCH", headers: jsonHeaders, body: JSON.stringify({ enabled }) }),
    [run],
  );
  const reset = useCallback(() => run("/api/me/share/reset", { method: "POST" }), [run]);

  return { share, failed, busy, retry, setEnabled, reset };
}

/** Copies `url` to the clipboard; when that is blocked, focuses the field with `fieldId` so it can be copied by hand. */
export function useCopyLink(url: string, fieldId: string) {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      document.getElementById(fieldId)?.focus();
    }
  }, [url, fieldId]);
  return { copied, copy };
}
