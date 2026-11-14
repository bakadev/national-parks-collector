"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import Link from "next/link";
import { MilestoneBadge } from "@/components/milestone-badge";
import { Dialog, DialogClose, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { useCollection } from "@/lib/collection/context";
import { milestoneProgress, type Milestone } from "@/lib/milestones";
import { getPark } from "@/lib/parks";
import { cn } from "@/lib/utils";

const CHIP_LIMIT = 8;

// Same format as the celebration dialog.
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

type Variant = "dialog" | "sheet";

/** Badge, name, how to earn it, progress or unlock date, and the parks still to go. */
function MilestoneDetailContent({ milestone, variant }: { milestone: Milestone; variant: Variant }) {
  const { data } = useCollection();
  const progress = milestoneProgress(milestone, data);
  const { got, of, unlocked, unlockedAt, remaining } = progress;
  const sheet = variant === "sheet";
  const Title = sheet ? DrawerTitle : DialogTitle;
  const Description = sheet ? DrawerDescription : DialogDescription;

  const shown = remaining.slice(0, CHIP_LIMIT);
  const more = remaining.length - shown.length;

  return (
    <>
      <MilestoneBadge milestone={milestone} progress={progress} size={sheet ? 112 : 150} className="mb-2" />
      <div className={cn("flex flex-col", sheet ? "gap-1" : "gap-3.5")}>
        <Title className={cn("m-0 font-display leading-tight font-semibold text-foreground", sheet ? "text-2xl" : "text-[28px]")}>
          {milestone.name}
        </Title>
        <Description className={cn("m-0 text-muted-foreground text-balance", sheet ? "text-sm" : "text-[15px]")}>
          {milestone.howTo}
        </Description>
        <p className={cn("m-0 font-semibold text-accent-text", sheet ? "text-sm" : "text-[15px]")}>
          {unlocked && unlockedAt
            ? `Unlocked ${dateFormat.format(new Date(unlockedAt))}`
            : `${got} of ${of} collected`}
        </p>
      </div>

      {!unlocked && remaining.length > 0 && (
        <div className="flex w-full flex-col gap-2 text-left">
          <p className="m-0 text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">Still to go</p>
          <ul className={cn(sheet ? "flex flex-col gap-2" : "flex flex-wrap gap-2")}>
            {shown.map((slug) => (
              <li key={slug} className={cn(sheet && "w-full")}>
                <Link
                  href={`/parks/${slug}`}
                  className={cn(
                    "border border-border bg-white font-semibold text-primary outline-none transition-colors hover:border-primary/40 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-background dark:hover:bg-accent",
                    sheet
                      ? "flex min-h-12 items-center justify-between rounded-[14px] px-4 text-[15px]"
                      : "inline-flex min-h-9 items-center rounded-full px-3 py-2 text-sm",
                  )}
                >
                  {getPark(slug)?.name ?? slug}
                  <span aria-hidden className={cn(!sheet && "ml-1")}>
                    →
                  </span>
                </Link>
              </li>
            ))}
            {more > 0 && (
              <li className={cn("text-sm font-semibold text-muted-foreground", sheet ? "px-1 pt-1" : "inline-flex items-center px-1")}>
                +{more} more
              </li>
            )}
          </ul>
        </div>
      )}
    </>
  );
}

type MilestoneDetailProps = {
  /** The milestone to show; kept while closing so the exit animation has content. */
  milestone: Milestone | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where focus goes when the detail closes (the badge that opened it). */
  returnFocus: () => HTMLElement | null;
};

/** A centred dialog at `md` and up, a bottom sheet on phones. */
export function MilestoneDetail({ milestone, open, onOpenChange, returnFocus }: MilestoneDetailProps) {
  const isDesktop = useIsDesktop();
  if (!milestone) return null;
  const finalFocus = () => returnFocus() ?? true;

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
        <DialogPortal>
          <DialogOverlay className="bg-[rgba(20,28,26,0.55)] supports-backdrop-filter:backdrop-blur-[2px] dark:bg-[rgba(5,10,8,0.7)]" />
          <DialogPrimitive.Popup
            data-slot="dialog-content"
            finalFocus={finalFocus}
            className={cn(
              "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[420px] max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3.5 overflow-y-auto",
              "rounded-[22px] bg-popover p-[30px] text-center text-popover-foreground outline-none",
              "shadow-[0_24px_64px_rgba(0,0,0,0.3)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.6)] dark:ring-1 dark:ring-white/8",
              "duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
              "motion-reduce:data-open:zoom-in-100 motion-reduce:data-closed:zoom-out-100",
            )}
          >
            <MilestoneDetailContent milestone={milestone} variant="dialog" />
            <DialogClose className="mt-1 min-h-[46px] w-full cursor-pointer rounded-full bg-primary text-[15px] font-semibold text-primary-foreground transition-colors outline-none hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50">
              Close
            </DialogClose>
          </DialogPrimitive.Popup>
        </DialogPortal>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DrawerContent
        finalFocus={finalFocus}
        className="rounded-t-[22px]! border-t-0! bg-card shadow-(--shadow-map-sheet)"
      >
        <div className="flex flex-col items-center gap-3.5 overflow-y-auto px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))] text-center">
          <div aria-hidden className="h-[5px] w-10 shrink-0 rounded-full bg-(--map-search-border)" />
          <MilestoneDetailContent milestone={milestone} variant="sheet" />
          <DrawerClose className="relative -mt-1 min-h-9 cursor-pointer rounded-full px-5 text-sm font-semibold text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']">
            Close
          </DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
