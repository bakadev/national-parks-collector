import { PARKS } from "@/data/parks";
import { statesWithParks } from "@/lib/parks";

/** A state is complete when every park located in it is collected. */
export function completedStates(collected: ReadonlySet<string>): string[] {
  return statesWithParks().filter((state) =>
    PARKS.filter((p) => p.states.includes(state)).every((p) =>
      collected.has(p.slug),
    ),
  );
}

/** States that are complete after but were not complete before. */
export function newlyCompletedStates(
  before: ReadonlySet<string>,
  after: ReadonlySet<string>,
): string[] {
  const done = new Set(completedStates(before));
  return completedStates(after).filter((s) => !done.has(s));
}
