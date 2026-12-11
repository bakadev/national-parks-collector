"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { CelebrationProvider, type CelebrationStep } from "@/components/celebration/celebration-context";
import { Patch } from "@/components/patch";
import { useAccount } from "@/components/session-collection-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { signInWithGoogle } from "@/lib/auth-client";
import { getPark, parkFullName } from "@/lib/parks";
import { sheetToShow } from "./nudge-rules";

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

const TITLE = "m-0 font-display text-[22px] leading-tight font-semibold text-balance md:text-[26px]";
const SUB = "m-0 text-[15px] leading-normal text-muted-foreground";

type TextPart = ComponentType<{ className?: string; children?: ReactNode }>;

function SheetBody({ slug, onNotNow, Title, Description }: {
  slug: string;
  onNotNow(): void;
  Title: TextPart;
  Description: TextPart;
}) {
  const park = getPark(slug);
  const fullName = park ? parkFullName(park) : slug;
  return (
    <div className="flex flex-col items-center gap-3.5 text-center">
      <Patch slug={slug} name={park?.name ?? slug} collected size="md" />
      <div className="flex flex-col gap-1.5">
        <Title className={TITLE}>{`${fullName} is in your collection`}</Title>
        <Description className={SUB}>
          Right now it’s only saved in this browser. Sign in to keep it, and see it on any device.
        </Description>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={() => void signInWithGoogle()}
        className="min-h-12 w-full gap-2.5 rounded-full bg-background text-base font-semibold"
      >
        <GoogleMark />
        Continue with Google
      </Button>
      <button
        type="button"
        onClick={onNotNow}
        className="relative min-h-11 rounded-full px-5 text-sm font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Not now
      </button>
      <Link
        href="/privacy"
        className="-mt-1 inline-flex min-h-11 items-center px-3 text-xs text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Privacy
      </Link>
    </div>
  );
}

function GoogleMark() {
  return (
    <span
      aria-hidden
      className="size-[18px] rounded-full bg-[conic-gradient(#ea4335_0_25%,#fbbc05_0_50%,#34a853_0_75%,#4285f4_0)]"
    />
  );
}

/** Bottom sheet below `md`, dialog above, like the park card and milestone detail. */
function SignUpSheet({ slug, open, onOpenChange }: { slug: string | null; open: boolean; onOpenChange(open: boolean): void }) {
  const isDesktop = useIsDesktop();
  if (!slug) return null;
  const close = () => onOpenChange(false);

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent showCloseButton={false} className="gap-0 rounded-[24px] p-8 sm:max-w-[420px]">
          <SheetBody slug={slug} onNotNow={close} Title={DialogTitle} Description={DialogDescription} />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="rounded-t-[22px]! border-t-0! bg-card">
        <div className="flex flex-col gap-4 px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))]">
          <div aria-hidden className="h-[5px] w-10 self-center rounded-full bg-border" />
          <SheetBody
            slug={slug}
            onNotNow={close}
            Title={DrawerTitle}
            Description={DrawerDescription}
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
