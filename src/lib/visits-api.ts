import { request } from "@/lib/collection/account-api";
import type { Visit, VisitInput } from "./visits";

export type VisitsByPark = Record<string, Visit[]>;

export type VisitsApi = {
  /** `shown`: the shared page shows visit counts and dates. */
  load(): Promise<{ visits: VisitsByPark; shown: boolean }>;
  add(slug: string, input: VisitInput): Promise<Visit>;
  update(id: string, input: VisitInput): Promise<Visit>;
  remove(id: string): Promise<void>;
};

const BASE = "/api/me/visits";
const idPath = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

export const visitsApi: VisitsApi = {
  load: async () => (await request(BASE, "GET")).json(),
  add: async (slug, input) => (await request(BASE, "POST", { park: slug, ...input })).json(),
  update: async (id, input) => (await request(idPath(id), "PUT", input)).json(),
  remove: async (id) => void (await request(idPath(id), "DELETE")),
};
