"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CelebrationProvider, type CelebrationStep } from "@/components/celebration/celebration-context";
import { Patch } from "@/components/patch";
import { useAccount } from "@/components/session-collection-provider";
import { signInWithGoogle } from "@/lib/auth-client";
import { getPark, parkFullName } from "@/lib/parks";
import { sheetToShow } from "./nudge-rules";
import { SignUpFrame } from "./sign-up-frame";

const KEY = "parks-collector:nudge-sheet";

function readCount(): number {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeCount(n: number) {
  try {
    localStorage.setItem(KEY, String(n));
  } catch {
    // Storage unavailable: it may show again next time, which is harmless.
  }
}

/**
 * The celebration provider plus Nudge C: after a guest's celebration closes, a one-time
 * sheet offers to save the park. The count is bumped when the sheet opens, so a reload
 * mid-sheet never shows it more than twice.
 */
export function SignUpNudges({ children }: { children: ReactNode }) {
  const { status } = useAccount();
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  });
  const [slug, setSlug] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // Closed (not just hidden) once they stop being a guest, so it can't reappear uncounted after sign-out.
  if (open && status !== "guest") setOpen(false);

  const onFinished = useCallback((shown: CelebrationStep[]) => {
    if (statusRef.current !== "guest") return;
    const count = readCount();
    const next = sheetToShow(count, shown);
    if (!next) return;
    writeCount(count + 1);
    setSlug(next.slug);
    setOpen(true);
  }, []);

  return (
    <>
      <CelebrationProvider onFinished={onFinished}>{children}</CelebrationProvider>
      <SignUpSheet slug={slug} open={open && status === "guest"} onOpenChange={setOpen} />
    </>
  );
}

/** Offers to keep a park the guest just collected. */
function SignUpSheet({ slug, open, onOpenChange }: { slug: string | null; open: boolean; onOpenChange(open: boolean): void }) {
  if (!slug) return null;
  const park = getPark(slug);
  const fullName = park ? parkFullName(park) : slug;
  return (
    <SignUpFrame
      open={open}
      onOpenChange={onOpenChange}
      art={<Patch slug={slug} name={park?.name ?? slug} collected size="md" />}
      title={`${fullName} is in your collection`}
      description="Right now it’s only saved in this browser. Sign in to keep it, and see it on any device."
      onContinue={() => void signInWithGoogle()}
    />
  );
}
