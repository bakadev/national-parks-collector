"use client";

import { CloudUpload, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { SignInButton } from "@/components/account/sign-in-button";
import { useAccount } from "@/components/session-collection-provider";

const KEY = "parks-collector:nudge-strip";
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
}

function isDismissed(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function dismiss() {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage unavailable: it hides until the next load.
  }
  listeners.forEach((l) => l());
}

// Hydration-safe: the server and first client render count it as dismissed (nothing shown).
const NOT_YET = () => true;

/** Nudge A: a quiet reminder, for guests only, that the collection lives in this browser. */
export function SignUpStrip() {
  const { status } = useAccount();
  const dismissed = useSyncExternalStore(subscribe, isDismissed, NOT_YET);
  if (status !== "guest" || dismissed) return null;

  return (
    <div
      role="region"
      aria-label="Save your collection"
      className="flex items-center gap-2.5 rounded-xl border border-state-complete/70 bg-state-complete/30 py-2 pr-1 pl-2.5 text-[13px] leading-snug text-foreground md:text-sm dark:border-state-complete/60 dark:bg-state-complete/25"
    >
      <span aria-hidden className="flex size-[26px] flex-none items-center justify-center rounded-full bg-primary text-primary-foreground">
        <CloudUpload className="size-3.5" />
      </span>
      <p className="m-0 flex-1">
        Saved in this browser only. <SignInButton variant="link" className="font-bold" /> to keep your parks on every device.
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={dismiss}
        className="relative flex size-11 flex-none items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 md:size-9"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
