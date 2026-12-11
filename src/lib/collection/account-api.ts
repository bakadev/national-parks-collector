import { sanitizeCollection } from "./sanitize";
import type { CollectionData } from "./types";

export type AccountApi = {
  load(): Promise<CollectionData>;
  put(slug: string, collectedAt: string): Promise<void>;
  remove(slug: string): Promise<void>;
  merge(parks: CollectionData["parks"]): Promise<CollectionData>;
};

export class AccountApiError extends Error {
  constructor(readonly status: number) {
    super(`Account API request failed (${status})`);
    this.name = "AccountApiError";
  }
}

const BASE = "/api/me/collection";

async function request(path: string, method: string, body?: unknown): Promise<Response> {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (!res.ok) throw new AccountApiError(res.status);
  return res;
}

const slugPath = (slug: string) => `${BASE}/${encodeURIComponent(slug)}`;
const asCollection = async (res: Response) => sanitizeCollection(await res.json()).data;

export const accountApi: AccountApi = {
  load: async () => asCollection(await request(BASE, "GET")),
  put: async (slug, collectedAt) => void (await request(slugPath(slug), "PUT", { collectedAt })),
  remove: async (slug) => void (await request(slugPath(slug), "DELETE")),
  merge: async (parks) => asCollection(await request(`${BASE}/merge`, "POST", { parks })),
};
