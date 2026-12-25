import { sanitizeCollection } from "./sanitize";
import type { CollectionData } from "./types";

export type AccountApi = {
  load(): Promise<CollectionData>;
  put(slug: string, collectedAt: string): Promise<void>;
  /** `visits`: how many of the park's visits may be deleted with it. */
  remove(slug: string, visits?: number): Promise<void>;
  putWishlist(slug: string, addedAt: string): Promise<void>;
  removeWishlist(slug: string): Promise<void>;
  merge(parks: CollectionData["parks"]): Promise<CollectionData>;
};

export class AccountApiError extends Error {
  constructor(
    readonly status: number,
    /** The response body's `error` code, such as `existing_account`, when it had one. */
    readonly code?: string,
    /** With `has-visits`: how many visits the park has. */
    readonly visits?: number,
  ) {
    super(`Account API request failed (${status})`);
    this.name = "AccountApiError";
  }
}

async function failure(res: Response): Promise<AccountApiError> {
  try {
    const body = (await res.json()) as { error?: unknown; visits?: unknown } | null;
    return new AccountApiError(
      res.status,
      typeof body?.error === "string" ? body.error : undefined,
      typeof body?.visits === "number" ? body.visits : undefined,
    );
  } catch {
    return new AccountApiError(res.status);
  }
}

const BASE = "/api/me/collection";

export async function request(path: string, method: string, body?: unknown): Promise<Response> {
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
  if (!res.ok) throw await failure(res);
  return res;
}

const slugPath = (slug: string) => `${BASE}/${encodeURIComponent(slug)}`;
const wishlistPath = (slug: string) => `/api/me/wishlist/${encodeURIComponent(slug)}`;
const asCollection = async (res: Response) => sanitizeCollection(await res.json()).data;

export const accountApi: AccountApi = {
  load: async () => asCollection(await request(BASE, "GET")),
  put: async (slug, collectedAt) => void (await request(slugPath(slug), "PUT", { collectedAt })),
  remove: async (slug, visits = 0) =>
    void (await request(slugPath(slug) + (visits > 0 ? `?visits=${visits}` : ""), "DELETE")),
  putWishlist: async (slug, addedAt) => void (await request(wishlistPath(slug), "PUT", { addedAt })),
  removeWishlist: async (slug) => void (await request(wishlistPath(slug), "DELETE")),
  merge: async (parks) => asCollection(await request(`${BASE}/merge`, "POST", { parks })),
};
