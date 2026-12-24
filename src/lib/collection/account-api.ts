import { sanitizeCollection } from "./sanitize";
import type { CollectionData } from "./types";

export type AccountApi = {
  load(): Promise<CollectionData>;
  put(slug: string, collectedAt: string): Promise<void>;
  remove(slug: string): Promise<void>;
  putWishlist(slug: string, addedAt: string): Promise<void>;
  removeWishlist(slug: string): Promise<void>;
  merge(parks: CollectionData["parks"]): Promise<CollectionData>;
};

export class AccountApiError extends Error {
  constructor(
    readonly status: number,
    /** The response body's `error` code, such as `existing_account`, when it had one. */
    readonly code?: string,
  ) {
    super(`Account API request failed (${status})`);
    this.name = "AccountApiError";
  }
}

async function errorCode(res: Response): Promise<string | undefined> {
  try {
    const body: unknown = await res.json();
    const code = (body as { error?: unknown } | null)?.error;
    return typeof code === "string" ? code : undefined;
  } catch {
    return undefined;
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
  if (!res.ok) throw new AccountApiError(res.status, await errorCode(res));
  return res;
}

const slugPath = (slug: string) => `${BASE}/${encodeURIComponent(slug)}`;
const wishlistPath = (slug: string) => `/api/me/wishlist/${encodeURIComponent(slug)}`;
const asCollection = async (res: Response) => sanitizeCollection(await res.json()).data;

export const accountApi: AccountApi = {
  load: async () => asCollection(await request(BASE, "GET")),
  put: async (slug, collectedAt) => void (await request(slugPath(slug), "PUT", { collectedAt })),
  remove: async (slug) => void (await request(slugPath(slug), "DELETE")),
  putWishlist: async (slug, addedAt) => void (await request(wishlistPath(slug), "PUT", { addedAt })),
  removeWishlist: async (slug) => void (await request(wishlistPath(slug), "DELETE")),
  merge: async (parks) => asCollection(await request(`${BASE}/merge`, "POST", { parks })),
};
