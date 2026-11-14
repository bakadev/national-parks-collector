import { PARKS, type Park } from "@/data/parks";
import { STATE_NAMES } from "@/data/states";
import { statesWithParks } from "@/lib/parks";

/** A park's state names joined with `separator` (", " by default). */
export function stateNamesOf(park: Pick<Park, "states">, separator = ", "): string {
  return park.states.map((s) => STATE_NAMES[s] ?? s).join(separator);
}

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
