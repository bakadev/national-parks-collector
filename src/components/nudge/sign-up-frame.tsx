"use client";

import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useIsDesktop } from "@/hooks/use-is-desktop";

const TITLE = "m-0 font-display text-[22px] leading-tight font-semibold text-balance md:text-[26px]";
const SUB = "m-0 text-[15px] leading-normal text-muted-foreground";

type TextPart = ComponentType<{ className?: string; children?: ReactNode }>;

type SignUpFrameProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Shown above the title (a patch). */
  art: ReactNode;
  title: string;
  description: string;
  /** Continue with Google. */
  onContinue(): void;
};

/** A sign-up offer: a bottom sheet below `md`, a dialog above, like the park card and milestone detail. */
export function SignUpFrame({ open, onOpenChange, ...content }: SignUpFrameProps) {
  const isDesktop = useIsDesktop();
  const onNotNow = () => onOpenChange(false);

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
        <DialogContent showCloseButton={false} className="gap-0 rounded-[24px] p-8 sm:max-w-[420px]">
          <Body {...content} onNotNow={onNotNow} Title={DialogTitle} Description={DialogDescription} />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DrawerContent className="rounded-t-[22px]! border-t-0! bg-card">
        <div className="flex flex-col gap-4 px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))]">
          <div aria-hidden className="h-[5px] w-10 self-center rounded-full bg-border" />
          <Body {...content} onNotNow={onNotNow} Title={DrawerTitle} Description={DrawerDescription} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function Body({
  art,
  title,
  description,
  onContinue,
  onNotNow,
  Title,
  Description,
}: Pick<SignUpFrameProps, "art" | "title" | "description" | "onContinue"> & {
  onNotNow(): void;
  Title: TextPart;
  Description: TextPart;
}) {
  return (
    <div className="flex flex-col items-center gap-3.5 text-center">
      {art}
      <div className="flex flex-col gap-1.5">
        <Title className={TITLE}>{title}</Title>
        <Description className={SUB}>{description}</Description>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={onContinue}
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
