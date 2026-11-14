"use client";

import { useRef, useState } from "react";
import { MilestoneBadge } from "@/components/milestone-badge";
import { useCollection } from "@/lib/collection/context";
import { MILESTONES, milestoneProgress, type MilestoneId } from "@/lib/milestones";
import { MilestoneDetail } from "./milestone-detail";

/**
 * The eight milestone badges with their progress rings: a grid on desktop, a row that scrolls
 * sideways on phones. Each badge opens its detail.
 */
export function MilestoneGrid() {
  const { data } = useCollection();
  const [selected, setSelected] = useState<MilestoneId | null>(null);
  const [open, setOpen] = useState(false);
  const buttons = useRef(new Map<MilestoneId, HTMLButtonElement>());

  const milestone = MILESTONES.find((m) => m.id === selected) ?? null;

  return (
    <section aria-labelledby="milestones-title" className="flex flex-col gap-3 md:gap-[18px]">
      <h2 id="milestones-title" className="font-display text-xl font-semibold md:text-[26px] md:tracking-[0.02em]">
        Milestones
      </h2>
      <ul className="-mx-4 flex gap-3.5 overflow-x-auto px-4 pt-1 pb-2 md:mx-0 md:grid md:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] md:gap-[22px] xl:grid-cols-8 xl:gap-x-4 md:overflow-visible md:px-0 md:pt-0 md:pb-0">
        {MILESTONES.map((m) => {
          const progress = milestoneProgress(m, data);
          const { got, of, unlocked } = progress;
          return (
            <li key={m.id} className="flex-none md:flex md:justify-center">
              <button
                ref={(el) => {
                  if (el) buttons.current.set(m.id, el);
                  else buttons.current.delete(m.id);
                }}
                type="button"
                aria-label={`${m.name}, ${unlocked ? "unlocked" : `${got} of ${of} collected`}`}
                aria-haspopup="dialog"
                onClick={() => {
                  setSelected(m.id);
                  setOpen(true);
                }}
                className="group flex w-[84px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl pt-0.5 pb-1 text-center text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:w-full md:max-w-[160px] md:gap-2.5"
              >
                <span
                  aria-hidden
                  className="transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                >
                  <MilestoneBadge milestone={m} progress={progress} size={76} className="md:hidden" />
                  <MilestoneBadge milestone={m} progress={progress} size={112} className="max-md:hidden" />
                </span>
                <span className="flex flex-col gap-0.5 pt-0.5 md:pt-1">
                  <span className="text-xs leading-tight font-semibold md:text-sm">{m.name}</span>
                  <span className="text-[11px] text-muted-foreground tabular-nums md:text-[13px]">
                    {unlocked ? "Unlocked" : `${got} / ${of}`}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <MilestoneDetail
        milestone={milestone}
        open={open}
        onOpenChange={setOpen}
        returnFocus={() => (selected ? (buttons.current.get(selected) ?? null) : null)}
      />
    </section>
  );
}
