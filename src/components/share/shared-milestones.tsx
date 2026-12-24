import { useId } from "react";
import { MilestoneBadge } from "@/components/milestone-badge";
import type { CollectionData } from "@/lib/collection/types";
import { MILESTONES, milestoneProgress } from "@/lib/milestones";

/** The milestones this collection has earned. Renders nothing when there are none. */
export function SharedMilestones({ data }: { data: CollectionData }) {
  const titleId = useId();
  const earned = MILESTONES.map((m) => ({ m, progress: milestoneProgress(m, data) })).filter((e) => e.progress.unlocked);
  if (earned.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 md:gap-[18px]">
      <h2 id={titleId} className="font-display text-xl font-semibold md:text-[26px] md:tracking-[0.02em]">
        Milestones earned
      </h2>
      <ul className="-mx-4 flex gap-3.5 overflow-x-auto px-4 pt-1 pb-2 md:mx-0 md:flex-wrap md:gap-[22px] md:overflow-visible md:p-0">
        {earned.map(({ m, progress }) => (
          <li key={m.id} className="flex w-[84px] flex-none flex-col items-center gap-1.5 text-center md:w-[140px] md:gap-2.5">
            <span aria-hidden>
              <MilestoneBadge milestone={m} progress={progress} size={76} className="md:hidden" />
              <MilestoneBadge milestone={m} progress={progress} size={112} className="max-md:hidden" />
            </span>
            <span className="text-xs leading-tight font-semibold md:text-sm">{m.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
