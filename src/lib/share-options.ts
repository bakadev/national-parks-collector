import type { MilestoneId } from "@/data/milestones";
import { PARKS } from "@/data/parks";
import type { CollectionData } from "@/lib/collection/types";
import { MILESTONES, milestoneProgress } from "@/lib/milestones";
import { parksInOrder } from "@/lib/share";
import { completedStates } from "@/lib/states";

export type ShareOptions = { parks: string[]; badges: MilestoneId[]; states: string[] };

/** Everything this collection can show off, newest first. */
export function shareOptions(data: CollectionData): ShareOptions {
  const order = parksInOrder(data);
  // A badge or state is as new as the last park it needed.
  const newest = <T>(items: T[], at: (item: T) => number) => items.sort((a, b) => at(b) - at(a));
  const earned = MILESTONES.map((m) => ({ id: m.id, progress: milestoneProgress(m, data) })).filter((m) => m.progress.unlocked);
  const finished = completedStates(new Set(order)).map((code) => ({
    code,
    at: Math.max(...PARKS.filter((p) => p.states.includes(code)).map((p) => order.indexOf(p.slug))),
  }));
  return {
    parks: [...order].reverse(),
    badges: newest(earned, (m) => Date.parse(m.progress.unlockedAt ?? "")).map((m) => m.id),
    states: newest(finished, (s) => s.at).map((s) => s.code),
  };
}
