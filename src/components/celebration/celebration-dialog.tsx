"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ArrowRight, Check, NotebookPen, Share2, XIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { IconLink } from "@/components/icon-link";
import { MilestoneBadge } from "@/components/milestone-badge";
import { Patch } from "@/components/patch";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { useVisits } from "@/components/visits/visits-context";
import { PARKS } from "@/data/parks";
import { STATE_NAMES } from "@/data/states";
import { useCollection } from "@/lib/collection/context";
import { formatCollectedDate } from "@/lib/format";
import { MILESTONES, milestoneProgress } from "@/lib/milestones";
import { getPark, parkFullName } from "@/lib/parks";
import { shareEnding, type Feature } from "@/lib/share-card";
import { cn } from "@/lib/utils";
import type { CelebrationStep } from "./celebration-context";

const CONFETTI_COLORS = ["#e0782f", "#1f4d3a", "#b9d3b0", "#fbf8f2", "#f2b45c"];

type CelebrationDialogProps = {
  sessionId: number;
  steps: CelebrationStep[];
  index: number;
  onAdvance(): void;
  onClose(): void;
  /** The person is leaving by one of the links. */
  onLeave(): void;
};

/** What the share page shows off when it is opened from this step. */
const stepFeature = (step: CelebrationStep): Feature => (step.kind === "milestone" ? { kind: "badge", id: step.id } : step);

export function CelebrationDialog({ sessionId, steps, index, onAdvance, onClose, onLeave }: CelebrationDialogProps) {
  const open = index < steps.length;
  // While closing, keep showing the last step so the exit animation has content.
  const shown = Math.min(index, steps.length - 1);
  const step = steps[shown];
  const last = index >= steps.length - 1;
  const primaryRef = useRef<HTMLButtonElement>(null);

  // A new step: the primary button takes focus so Enter advances.
  useEffect(() => {
    if (open) primaryRef.current?.focus();
  }, [open, index]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      {step && (
        <DialogPortal>
          <DialogOverlay className="duration-200 bg-[rgba(20,28,26,0.62)] supports-backdrop-filter:backdrop-blur-[2px] dark:bg-[rgba(5,10,8,0.72)]" />
          <DialogPrimitive.Popup
            data-slot="dialog-content"
            initialFocus={primaryRef}
            className={cn(
              "fixed top-1/2 left-1/2 z-50 flex w-[440px] max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[18px] overflow-x-hidden overflow-y-auto max-h-[calc(100dvh-1.5rem)]",
              "rounded-[24px] bg-popover px-7 pt-9 pb-7 text-center text-popover-foreground outline-none sm:px-9",
              "shadow-[0_24px_64px_rgba(0,0,0,0.35)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.6)] dark:ring-1 dark:ring-white/8",
              "duration-200 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fill-mode-forwards data-closed:fade-out-0 data-closed:zoom-out-95",
              "motion-reduce:data-open:zoom-in-100 motion-reduce:data-closed:zoom-out-100",
            )}
          >
            <Confetti key={`confetti-${sessionId}`} />

            <div key={`step-${shown}`} className="relative z-10 flex w-full flex-col items-center gap-[18px]">
              <StepBody step={step} />
            </div>

            {steps.length > 1 && (
              <div aria-hidden className="relative z-10 flex gap-1.5">
                {steps.map((_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
                      i === shown
                        ? "w-[22px] bg-primary"
                        : "w-1.5 bg-[#cfc7b7] dark:bg-white/20",
                    )}
                  />
                ))}
              </div>
            )}

            <div className="relative z-10 flex w-full flex-col gap-3">
              <Button
                ref={primaryRef}
                type="button"
                onClick={onAdvance}
                className="min-h-12 w-full rounded-full text-base font-semibold"
              >
                {last ? "Done" : "Continue"}
              </Button>
              {/* The park window's row: a wide button, then round outlined icons. */}
              <div className="flex items-center gap-2.5">
                <Link
                  // With the park's own window open: that is where visits are added.
                  href={step.kind === "park" ? `/collection?park=${step.slug}` : "/collection"}
                  onClick={onLeave}
                  className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full border border-(--map-search-border) px-3 text-[15px] font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 md:min-h-11"
                >
                  Collection
                </Link>
                <IconLink
                  href={`/share${shareEnding(stepFeature(step), "art")}`}
                  label={`Share this ${step.kind === "milestone" ? "badge" : step.kind}`}
                  icon={Share2}
                  onClick={onLeave}
                />
                {step.kind === "park" && (
                  <IconLink
                    href={`/parks/${step.slug}`}
                    label={`View ${getPark(step.slug)?.name ?? step.slug} park page`}
                    tip="Park page"
                    icon={ArrowRight}
                    onClick={onLeave}
                  />
                )}
              </div>
            </div>

            <DialogClose
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  // 28px to look at, 44px to hit: the pseudo-element extends the target 8px each side.
                  className="absolute top-3 right-3 z-20 rounded-full text-muted-foreground after:absolute after:-inset-2 after:content-['']"
                />
              }
            >
              <XIcon />
              <span className="sr-only">Close</span>
            </DialogClose>
          </DialogPrimitive.Popup>
        </DialogPortal>
      )}
    </Dialog>
  );
}

const EYEBROW = "relative m-0 text-xs font-semibold tracking-[0.14em] text-accent-text uppercase";
const TITLE = "m-0 font-display text-[32px] leading-[1.1] font-semibold text-balance";
const SUB = "m-0 text-[15px] leading-normal text-muted-foreground";
// Same height as the xl patch, so the dialog keeps its size from step to step.
const VISUAL = "flex h-[228px] items-center justify-center";
// The lighter entrance for milestone and state steps; fade only with reduced motion.
const RISE = "animate-[celebrate-rise_420ms_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-[celebrate-fade_200ms_ease-out_both]";

function StepBody({ step }: { step: CelebrationStep }) {
  const { data } = useCollection();
  const { state: visits } = useVisits();

  if (step.kind === "park") {
    const park = getPark(step.slug);
    const name = park?.name ?? step.slug;
    return (
      <>
        <p className={EYEBROW}>Patch collected</p>
        <div className="animate-[patch-stamp_500ms_cubic-bezier(0.34,1.4,0.64,1)_both] motion-reduce:animate-[celebrate-fade_200ms_ease-out_both]">
          <Patch slug={step.slug} name={name} collected size="xl" />
        </div>
        <div className="flex flex-col gap-1.5">
          <DialogTitle className={TITLE}>{park ? parkFullName(park) : `${name} National Park`}</DialogTitle>
          <DialogDescription className={SUB}>
            Collected · {formatCollectedDate(step.collectedAt)} · park {step.count} of {PARKS.length}
          </DialogDescription>
        </div>
        {visits !== "off" && (
          <p className="m-0 flex w-full items-center gap-3 rounded-xl border border-state-complete/70 bg-state-complete/30 px-3.5 py-3 text-left text-sm leading-snug font-medium dark:border-state-complete/60 dark:bg-state-complete/25">
            <NotebookPen aria-hidden className="size-5 shrink-0 text-accent-text" />
            <span className="text-balance">Add visits and personal notes anytime from your Collection page.</span>
          </p>
        )}
      </>
    );
  }

  if (step.kind === "milestone") {
    const milestone = MILESTONES.find((m) => m.id === step.id)!;
    return (
      <>
        <p className={EYEBROW}>Milestone unlocked</p>
        <div className={VISUAL}>
          <div className={cn("rounded-full shadow-[0_12px_28px_rgba(180,82,26,0.35)]", RISE)}>
            <MilestoneBadge milestone={milestone} progress={milestoneProgress(milestone, data)} size={180} />
          </div>
        </div>
        <div className={cn("flex flex-col gap-1.5", RISE)}>
          <DialogTitle className={TITLE}>{milestone.name}</DialogTitle>
          <DialogDescription className={SUB}>{milestone.howTo}</DialogDescription>
        </div>
      </>
    );
  }

  const stateName = STATE_NAMES[step.code] ?? step.code;
  return (
    <>
      <p className={EYEBROW}>State complete</p>
      <div className={VISUAL}>
        <div className={RISE}>
          <StateMedallion code={step.code} />
        </div>
      </div>
      <div className={cn("flex flex-col gap-1.5", RISE)}>
        <DialogTitle className={TITLE}>{stateName}</DialogTitle>
        <DialogDescription className={SUB}>Every national park in {stateName} collected</DialogDescription>
      </div>
    </>
  );
}

/** The state step's visual: the postal code on a map-green medallion, in the milestone badge's language. */
function StateMedallion({ code }: { code: string }) {
  return (
    <div aria-hidden className="relative size-[180px]">
      <div className="absolute inset-0 rounded-full border-[3px] border-primary/70 shadow-[0_12px_28px_rgba(31,77,58,0.28)]" />
      <div className="absolute inset-[11px] flex items-center justify-center rounded-full bg-state-complete">
        <div className="absolute inset-[7px] rounded-full border border-dashed border-primary/35" />
        <span className="font-display text-[68px] leading-none font-bold tracking-[0.04em] text-primary dark:text-foreground">
          {code}
        </span>
      </div>
      <span className="absolute -bottom-2 left-1/2 flex size-9 -translate-x-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_0_0_3px_var(--popover)]">
        <Check className="size-5" strokeWidth={3} />
      </span>
    </div>
  );
}

/** Fires one burst from behind the patch when mounted (once per open; keyed by session). */
function Confetti() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let reset: (() => void) | undefined;
    import("canvas-confetti").then(({ default: confetti }) => {
      if (cancelled) return;
      const fire = confetti.create(canvas, { resize: true, useWorker: false });
      reset = () => fire.reset();
      void fire({
        particleCount: 90,
        spread: 110,
        startVelocity: 34,
        gravity: 0.9,
        ticks: 260,
        scalar: 0.85,
        origin: { x: 0.5, y: 0.62 },
        colors: CONFETTI_COLORS,
        shapes: ["square", "circle"],
        disableForReducedMotion: true,
      });
    });
    return () => {
      cancelled = true;
      reset?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[300px] w-full"
    />
  );
}
