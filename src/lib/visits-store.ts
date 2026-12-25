import { sortVisits, type Visit, type VisitInput } from "./visits";
import type { VisitsApi, VisitsByPark } from "./visits-api";

export type VisitsSnapshot = { state: "loading" | "ready" | "failed"; visits: VisitsByPark; shown: boolean };

export const LOADING: VisitsSnapshot = { state: "loading", visits: {}, shown: false };

/**
 * One person's visits, in memory only: notes are private, and a shared computer must not keep them.
 * Changes show once the server has them, so nobody believes a note is saved when it isn't.
 */
export class VisitsStore {
  private snapshot = LOADING;
  private readonly listeners = new Set<() => void>();
  private loads = 0;
  private changes = 0;

  constructor(private readonly api: VisitsApi) {}

  getSnapshot = (): VisitsSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Never rejects: a first load that fails is the "failed" state, and a later one keeps what is there. */
  load = async (): Promise<void> => {
    const load = ++this.loads;
    const changes = this.changes;
    if (this.snapshot.state === "failed") this.set(LOADING);
    try {
      const { visits, shown } = await this.api.load();
      if (load !== this.loads) return; // a newer load wins
      if (changes !== this.changes) return this.load(); // read before a change landed
      this.set({ state: "ready", visits, shown });
    } catch {
      if (load === this.loads && this.snapshot.state !== "ready") this.set({ ...this.snapshot, state: "failed" });
    }
  };

  async add(slug: string, input: VisitInput): Promise<void> {
    const saved = await this.api.add(slug, input);
    this.change((visits) => ({ ...visits, [slug]: sortVisits([saved, ...without(visits[slug], saved.id)]) }));
  }

  async update(id: string, input: VisitInput): Promise<void> {
    const saved = await this.api.update(id, input);
    this.change((visits) => each(visits, (list) => sortVisits(list.map((v) => (v.id === id ? saved : v)))));
  }

  async remove(id: string): Promise<void> {
    await this.api.remove(id);
    this.change((visits) => each(visits, (list) => without(list, id)));
  }

  private change(next: (visits: VisitsByPark) => VisitsByPark): void {
    this.changes++;
    this.set({ ...this.snapshot, visits: next(this.snapshot.visits) });
  }

  private set(snapshot: VisitsSnapshot): void {
    this.snapshot = snapshot;
    this.listeners.forEach((l) => l());
  }
}

const without = (list: readonly Visit[] = [], id: string) => list.filter((v) => v.id !== id);
const each = (visits: VisitsByPark, fn: (list: Visit[]) => Visit[]): VisitsByPark =>
  Object.fromEntries(Object.entries(visits).map(([slug, list]) => [slug, fn(list)]));
