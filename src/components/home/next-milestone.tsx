"use client";

import Link from "next/link";
import { MilestoneBadge } from "@/components/milestone-badge";
import { useCollection } from "@/lib/collection/context";
import type { CollectionData } from "@/lib/collection/types";
import { MILESTONES, milestoneProgress, type Milestone } from "@/lib/milestones";
import { getPark } from "@/lib/parks";
import { cn } from "@/lib/utils";

/**
 * The locked milestone closest to done (highest got/of). Ties go to MILESTONES order.
 * Null when every milestone is unlocked.
 */
export function pickNextMilestone(data: CollectionData): Milestone | null {
  let best: { m: Milestone; frac: number } | null = null;
  for (const m of MILESTONES) {
    const { got, of, unlocked } = milestoneProgress(m, data);
    if (unlocked) continue;
    const frac = of > 0 ? got / of : 0;
    if (!best || frac > best.frac) best = { m, frac };
  }
  return best?.m ?? null;
}

/** The "Next milestone" nudge in the hero: badge, name with progress, and what is left. */
export function NextMilestone({ className }: { className?: string }) {
  const { data } = useCollection();
  const milestone = pickNextMilestone(data);

  if (!milestone) {
    return <p className={cn("text-[15px] font-semibold text-foreground", className)}>All milestones unlocked</p>;
  }

  const progress = milestoneProgress(milestone, data);
  const { got, of, remaining } = progress;
  const left = of - got;
  const first = getPark(remaining[0])?.name ?? remaining[0];
  const toGo =
    milestone.rule.kind === "set"
      ? remaining.length === 1
        ? `${first} to go`
        : `${first} + ${remaining.length - 1} more to go`
      : `${left} ${left === 1 ? "park" : "parks"} to go`;

  return (
    <Link
      href="/collection"
      className={cn(
        "flex items-center gap-3.5 rounded-2xl border border-border bg-white px-3.5 py-3 text-foreground transition-[border-color,box-shadow] outline-none hover:border-primary/35 hover:shadow-[0_4px_14px_rgba(40,30,20,0.08)] focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-card dark:hover:shadow-[0_4px_14px_rgba(0,0,0,0.3)]",
        className,
      )}
    >
      {/* The text says the same thing; keep the link's name short. */}
      <span aria-hidden className="shrink-0">
        <MilestoneBadge milestone={milestone} progress={progress} size={56} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">
          Next milestone
        </span>
        <span className="text-base font-semibold">
          {milestone.name} · {got} of {of}
        </span>
        <span className="text-sm text-muted-foreground">{toGo}</span>
      </span>
    </Link>
  );
}
