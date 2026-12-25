import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountStore } from "@/lib/collection/account-store";
import { STORAGE_KEY } from "@/lib/collection/local-storage-store";
import type { CollectionData } from "@/lib/collection/types";

type User = { id: string; name: string; email: string; image?: string | null; createdAt?: Date };
type SessionState = { data: { user: User } | null; isPending: boolean; error?: { status: number } | null };

const auth = vi.hoisted(() => {
  let state: SessionState = { data: null, isPending: false };
  const listeners = new Set<() => void>();
  const set = (next: SessionState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  return {
    get: () => state,
    set,
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    refetch: vi.fn(async () => {}),
    signOut: vi.fn(async (): Promise<{ data: unknown; error: { code?: string; message?: string } | null }> => {
      set({ data: null, isPending: false });
      return { data: { success: true }, error: null };
    }),
    deleteUser: vi.fn(async (): Promise<{ error: { code?: string; message?: string } | null }> => {
      set({ data: null, isPending: false });
      return { error: null };
    }),
  };
});

vi.mock("@/lib/auth-client", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    useSession: () => ({
      ...useSyncExternalStore(auth.subscribe, auth.get, auth.get),
      refetch: auth.refetch,
    }),
    signOut: () => auth.signOut(),
    deleteUser: () => auth.deleteUser(),
  };
});

const api = vi.hoisted(() => ({
  load: vi.fn(),
  put: vi.fn(),
  remove: vi.fn(),
  merge: vi.fn(),
  putWishlist: vi.fn(),
  removeWishlist: vi.fn(),
}));

vi.mock("@/lib/collection/account-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/collection/account-api")>()),
  accountApi: api,
}));

const toast = vi.hoisted(() => ({ error: vi.fn(), message: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { AccountApiError } from "@/lib/collection/account-api";
import { useCollection } from "@/lib/collection/context";
import { rememberIntent, takeIntent } from "@/lib/wishlist-intent";
import {
  AuthError,
  EXISTING_ACCOUNT_MESSAGE,
  SessionCollectionProvider,
  pendingMergeKey,
  useAccount,
} from "./session-collection-provider";

const OLD = "2026-01-01T00:00:00.000Z";
const data = (parks: CollectionData["parks"]): CollectionData => ({ version: 1, parks });
const ALICE: User = { id: "user-a", name: "Alice", email: "a@example.com", image: null };
const BOB: User = { id: "user-b", name: "Bob", email: "b@example.com", image: "https://img/b.png" };

const signedIn = (user: User): SessionState => ({ data: { user }, isPending: false });
const LAST_USER = "parks-collector:last-user";
const pendingKey = (id: string) => `parks-collector:pending-merge:${id}`;

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Seen = { status: string; userId: string | null; parks: string[]; store: unknown; account: boolean };

function Probe({ log }: { log?: Seen[] }) {
  const { collected, store } = useCollection();
  const account = useAccount();
  const [deleteError, setDeleteError] = useState("");
  const [signOutError, setSignOutError] = useState("");
  const parks = [...collected].sort();
  const isAccount = store instanceof AccountStore;
  log?.push({ status: account.status, userId: account.user?.id ?? null, parks, store, account: isAccount });
  return (
    <div>
      <span data-testid="status">{account.status}</span>
      <span data-testid="user">{account.user ? JSON.stringify(account.user) : ""}</span>
      <span data-testid="parks">{parks.join(",")}</span>
      <button onClick={() => store.setCollected("zion", true)}>collect zion</button>
      <span data-testid="store">{isAccount ? "account" : "guest"}</span>
      <button onClick={() => void account.signOut().catch((e: Error) => setSignOutError(e.message || "failed"))}>
        sign out
      </button>
      <span data-testid="sign-out-error">{signOutError}</span>
      <button onClick={() => void account.deleteAccount().catch((e: Error) => setDeleteError(e.message))}>
        delete account
      </button>
      <span data-testid="delete-error">{deleteError}</span>
    </div>
  );
}

function renderProvider(log?: Seen[]) {
  return render(
    <StrictMode>
      <SessionCollectionProvider>
        <Probe log={log} />
      </SessionCollectionProvider>
    </StrictMode>,
  );
}

const parksText = () => screen.getByTestId("parks").textContent;

describe("SessionCollectionProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    auth.set({ data: null, isPending: false });
    auth.refetch.mockClear();
    auth.signOut.mockClear();
    auth.deleteUser.mockClear();
    toast.error.mockClear();
    toast.message.mockClear();
    for (const fn of Object.values(api)) fn.mockReset();
    api.load.mockResolvedValue(data({}));
    api.put.mockResolvedValue(undefined);
    api.remove.mockResolvedValue(undefined);
    api.putWishlist.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it("guest: collecting writes parks-collector:v1", async () => {
    renderProvider();
    expect(screen.getByTestId("status").textContent).toBe("guest");
    await userEvent.click(screen.getByText("collect zion"));
    expect(parksText()).toBe("zion");
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string).parks).toHaveProperty("zion");
    expect(api.put).not.toHaveBeenCalled();
  });

  it("shows the guest collection with status loading while the session is pending", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ zion: { collectedAt: OLD } })));
    auth.set({ data: null, isPending: true });
    renderProvider();
    expect(screen.getByTestId("status").textContent).toBe("loading");
    expect(parksText()).toBe("zion");
    expect(api.merge).not.toHaveBeenCalled();
  });

  it("signed in with guest parks: merges them once, then removes the guest key", async () => {
    const guest = { zion: { collectedAt: OLD } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data(guest)));
    api.merge.mockResolvedValue(data({ ...guest, acadia: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(parksText()).toBe("acadia,zion"));
    expect(api.merge).toHaveBeenCalledTimes(1);
    expect(api.merge).toHaveBeenCalledWith(guest);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("a failed merge still loads the account and keeps the parks pending for that user", async () => {
    const guest = { zion: { collectedAt: OLD } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data(guest)));
    api.merge.mockRejectedValue(new AccountApiError(500));
    api.load.mockResolvedValue(data({ acadia: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(parksText()).toBe("acadia"));
    expect(api.merge).toHaveBeenCalledTimes(1);
    expect(api.load).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem(pendingKey(ALICE.id)) as string)).toEqual(data(guest));
  });

  it("a failed merge stays with its user: empty guest view after sign-out, never merged into another account", async () => {
    const guest = { zion: { collectedAt: OLD } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data(guest)));
    api.merge.mockRejectedValueOnce(new AccountApiError(500));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(api.load).toHaveBeenCalledTimes(1));

    await userEvent.click(screen.getByText("sign out"));
    expect(screen.getByTestId("status").textContent).toBe("guest");
    expect(parksText()).toBe("");

    act(() => auth.set(signedIn(BOB)));
    await waitFor(() => expect(api.load).toHaveBeenCalledTimes(2));
    expect(api.merge).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByText("sign out"));

    api.merge.mockResolvedValueOnce(data(guest));
    act(() => auth.set(signedIn(ALICE)));
    await waitFor(() => expect(api.merge).toHaveBeenCalledTimes(2));
    expect(api.merge).toHaveBeenLastCalledWith(guest);
    await waitFor(() => expect(localStorage.getItem(pendingKey(ALICE.id))).toBeNull());
    expect(parksText()).toBe("zion");
  });

  describe("signing into an existing account", () => {
    it("discards the guest parks when the server refuses the merge (409), with a note, and loads the account", async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ zion: { collectedAt: OLD } })));
      localStorage.setItem(pendingKey(ALICE.id), JSON.stringify(data({ acadia: { collectedAt: OLD } })));
      api.merge.mockRejectedValue(new AccountApiError(409, "existing_account"));
      api.load.mockResolvedValue(data({ arches: { collectedAt: OLD } }));
      auth.set(signedIn(ALICE));
      renderProvider();
      await waitFor(() => expect(parksText()).toBe("arches"));
      expect(api.merge).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(pendingKey(ALICE.id))).toBeNull();
      expect(toast.message).toHaveBeenCalledTimes(1);
      expect(toast.message).toHaveBeenCalledWith(EXISTING_ACCOUNT_MESSAGE, expect.anything());
      expect(EXISTING_ACCOUNT_MESSAGE).toBe(
        "You already have a collection, so parks picked while signed out weren’t added.",
      );
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("a network failure keeps the parks pending, with no note", async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ zion: { collectedAt: OLD } })));
      api.merge.mockRejectedValue(new TypeError("Failed to fetch"));
      auth.set(signedIn(ALICE));
      renderProvider();
      await waitFor(() => expect(api.load).toHaveBeenCalledTimes(1));
      expect(JSON.parse(localStorage.getItem(pendingKey(ALICE.id)) as string)).toEqual(
        data({ zion: { collectedAt: OLD } }),
      );
      expect(toast.message).not.toHaveBeenCalled();
    });

    it("a 409 with another code is retried later like any failure", async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ zion: { collectedAt: OLD } })));
      api.merge.mockRejectedValue(new AccountApiError(409));
      auth.set(signedIn(ALICE));
      renderProvider();
      await waitFor(() => expect(api.load).toHaveBeenCalledTimes(1));
      expect(localStorage.getItem(pendingKey(ALICE.id))).not.toBeNull();
      expect(toast.message).not.toHaveBeenCalled();
    });

    it("with no guest parks: no merge and no note", async () => {
      api.load.mockResolvedValue(data({ arches: { collectedAt: OLD } }));
      auth.set(signedIn(ALICE));
      renderProvider();
      await waitFor(() => expect(parksText()).toBe("arches"));
      expect(api.merge).not.toHaveBeenCalled();
      expect(toast.message).not.toHaveBeenCalled();
    });
  });

  it("merges the user's pending parks with the guest parks, keeping the earliest date", async () => {
    const EARLIER = "2025-06-01T00:00:00.000Z";
    localStorage.setItem(pendingKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(data({ zion: { collectedAt: EARLIER }, acadia: { collectedAt: OLD } })),
    );
    api.merge.mockImplementation(async (parks: CollectionData["parks"]) => data(parks));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(parksText()).toBe("acadia,zion"));
    expect(api.merge).toHaveBeenCalledWith({
      zion: { collectedAt: EARLIER },
      acadia: { collectedAt: OLD },
    });
    expect(localStorage.getItem(pendingKey(ALICE.id))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("signed in with an empty guest collection: no merge call, loads the account", async () => {
    api.load.mockResolvedValue(data({ acadia: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(parksText()).toBe("acadia"));
    expect(api.merge).not.toHaveBeenCalled();
    expect(screen.getByTestId("status").textContent).toBe("signed-in");
  });

  it("paints the user's cached copy before the load finishes", async () => {
    localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
    const load = deferred<CollectionData>();
    api.load.mockReturnValue(load.promise);
    auth.set(signedIn(ALICE));
    renderProvider();
    expect(parksText()).toBe("zion");
    await act(async () => load.resolve(data({ acadia: { collectedAt: OLD } })));
    expect(parksText()).toBe("acadia");
  });

  it("a returning user's cached parks paint while the session is pending, on the same store once confirmed", async () => {
    localStorage.setItem(LAST_USER, ALICE.id);
    localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
    const load = deferred<CollectionData>();
    api.load.mockReturnValue(load.promise);
    auth.set({ data: null, isPending: true });
    const log: Seen[] = [];
    renderProvider(log);
    expect(screen.getByTestId("status").textContent).toBe("loading");
    expect(parksText()).toBe("zion");
    expect(api.load).not.toHaveBeenCalled();

    act(() => auth.set(signedIn(ALICE)));
    expect(screen.getByTestId("status").textContent).toBe("signed-in");
    await act(async () => load.resolve(data({ zion: { collectedAt: OLD } })));
    expect(new Set(log.map((seen) => seen.store)).size).toBe(1);
    for (const seen of log) expect(seen.parks).toEqual(["zion"]);
  });

  it("drops the last-user hint when the session resolves to a guest", () => {
    localStorage.setItem(LAST_USER, ALICE.id);
    localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ acadia: { collectedAt: OLD } })));
    auth.set({ data: null, isPending: true });
    renderProvider();
    expect(parksText()).toBe("zion");
    act(() => auth.set({ data: null, isPending: false }));
    expect(screen.getByTestId("status").textContent).toBe("guest");
    expect(parksText()).toBe("acadia");
    expect(localStorage.getItem(LAST_USER)).toBeNull();
  });

  it("switches from the hinted user to the confirmed one without showing the hint's parks", async () => {
    localStorage.setItem(LAST_USER, ALICE.id);
    localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
    auth.set({ data: null, isPending: true });
    const log: Seen[] = [];
    renderProvider(log);
    act(() => auth.set(signedIn(BOB)));
    await waitFor(() => expect(api.load).toHaveBeenCalledTimes(1));
    for (const seen of log.filter((s) => s.userId === BOB.id)) expect(seen.parks).not.toContain("zion");
    expect(localStorage.getItem(LAST_USER)).toBe(BOB.id);
  });

  it("switching users never shows the previous user's cache", async () => {
    localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
    api.load.mockResolvedValueOnce(data({ zion: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    const log: Seen[] = [];
    renderProvider(log);
    await waitFor(() => expect(parksText()).toBe("zion"));

    const bobLoad = deferred<CollectionData>();
    api.load.mockReturnValue(bobLoad.promise);
    act(() => auth.set(signedIn(BOB)));
    expect(parksText()).toBe("");
    await act(async () => bobLoad.resolve(data({ acadia: { collectedAt: OLD } })));
    expect(parksText()).toBe("acadia");

    const asBob = log.filter((s) => s.userId === BOB.id);
    expect(asBob.length).toBeGreaterThan(0);
    for (const seen of asBob) expect(seen.parks).not.toContain("zion");
  });

  it("sign-out removes parks-collector:account:{id} and shows an empty collection", async () => {
    api.load.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(parksText()).toBe("zion"));
    expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).not.toBeNull();

    await userEvent.click(screen.getByText("sign out"));
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
    expect(screen.getByTestId("status").textContent).toBe("guest");
    expect(parksText()).toBe("");
  });

  it("deleting the account removes the cache and the last-user hint and shows the guest state", async () => {
    api.load.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(parksText()).toBe("zion"));
    localStorage.setItem(pendingMergeKey(ALICE.id), JSON.stringify({ version: 1, parks: {} }));
    await userEvent.click(screen.getByText("delete account"));
    expect(auth.deleteUser).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(pendingMergeKey(ALICE.id))).toBeNull();
    expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
    expect(localStorage.getItem(LAST_USER)).toBeNull();
    expect(screen.getByTestId("status").textContent).toBe("guest");
    expect(parksText()).toBe("");
  });

  it("a failing session refetch after a successful deletion is not a failed deletion", async () => {
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(api.load).toHaveBeenCalled());
    auth.refetch.mockRejectedValueOnce(new Error("offline"));
    await userEvent.click(screen.getByText("delete account"));
    await waitFor(() => expect(auth.refetch).toHaveBeenCalled());
    expect(screen.getByTestId("delete-error").textContent).toBe("");
  });

  it("a refused deletion keeps the session and the cache, and reports the error", async () => {
    api.load.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
    auth.deleteUser.mockResolvedValueOnce({ error: { code: "SESSION_EXPIRED", message: "Session expired." } });
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(parksText()).toBe("zion"));
    await userEvent.click(screen.getByText("delete account"));
    await waitFor(() => expect(screen.getByTestId("delete-error").textContent).toBe("Session expired."));
    expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).not.toBeNull();
    expect(screen.getByTestId("status").textContent).toBe("signed-in");
  });

  it("sign-out removes the last-user hint", async () => {
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(localStorage.getItem(LAST_USER)).toBe(ALICE.id));
    await userEvent.click(screen.getByText("sign out"));
    expect(localStorage.getItem(LAST_USER)).toBeNull();
  });

  it("a save failing after sign-out neither recreates the account cache nor toasts", async () => {
    const put = deferred<void>();
    api.put.mockReturnValue(put.promise);
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(api.load).toHaveBeenCalled());
    await userEvent.click(screen.getByText("collect zion"));
    await userEvent.click(screen.getByText("sign out"));
    expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
    await act(async () => put.reject(new AccountApiError(401)));
    expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
    expect(parksText()).toBe("");
  });

  it("after a merge and sign-out, the guest collection is empty", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ zion: { collectedAt: OLD } })));
    api.merge.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toBeNull());
    await userEvent.click(screen.getByText("sign out"));
    expect(screen.getByTestId("status").textContent).toBe("guest");
    expect(parksText()).toBe("");
  });

  it("a failed save shows the toast", async () => {
    api.put.mockRejectedValue(new AccountApiError(500));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(api.load).toHaveBeenCalled());
    await userEvent.click(screen.getByText("collect zion"));
    await waitFor(() => expect(parksText()).toBe(""));
    expect(toast.error).toHaveBeenCalledWith(
      "Couldn’t save that change. Check your connection and try again.",
      expect.anything(),
    );
  });

  it("refreshes when the window regains focus while signed in", async () => {
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(api.load).toHaveBeenCalledTimes(1));
    api.load.mockResolvedValue(data({ acadia: { collectedAt: OLD } }));
    await act(async () => void window.dispatchEvent(new Event("focus")));
    expect(api.load).toHaveBeenCalledTimes(2);
    expect(parksText()).toBe("acadia");
  });

  it("does not load the account on focus while a guest", async () => {
    renderProvider();
    await act(async () => void window.dispatchEvent(new Event("focus")));
    expect(api.load).not.toHaveBeenCalled();
  });

  it("a 401 while loading refetches the session", async () => {
    api.load.mockRejectedValue(new AccountApiError(401));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(auth.refetch).toHaveBeenCalled());
  });

  describe("a failed sign-out", () => {
    it("a refused sign-out ({ error }) rejects with an AuthError and keeps the store and the cache", async () => {
      api.load.mockResolvedValue(data({ acadia: { collectedAt: OLD } }));
      auth.signOut.mockResolvedValueOnce({ data: null, error: { code: "FAILED", message: "Nope." } });
      auth.set(signedIn(ALICE));
      renderProvider();
      await waitFor(() => expect(parksText()).toBe("acadia"));
      await userEvent.click(screen.getByText("sign out"));
      await waitFor(() => expect(screen.getByTestId("sign-out-error").textContent).toBe("Nope."));
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).not.toBeNull();
      expect(localStorage.getItem(LAST_USER)).toBe(ALICE.id);
      expect(screen.getByTestId("status").textContent).toBe("signed-in");
      await userEvent.click(screen.getByText("collect zion"));
      expect(api.put).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(parksText()).toBe("acadia,zion"));
    });

    it("a sign-out that throws (network) rejects and keeps the store and the cache", async () => {
      api.load.mockResolvedValue(data({ acadia: { collectedAt: OLD } }));
      auth.signOut.mockRejectedValueOnce(new TypeError("Failed to fetch"));
      auth.set(signedIn(ALICE));
      renderProvider();
      await waitFor(() => expect(parksText()).toBe("acadia"));
      await userEvent.click(screen.getByText("sign out"));
      await waitFor(() => expect(screen.getByTestId("sign-out-error").textContent).toBe("Failed to fetch"));
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).not.toBeNull();
      await userEvent.click(screen.getByText("collect zion"));
      expect(api.put).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(parksText()).toBe("acadia,zion"));
    });

    it("the refusal is an AuthError carrying Better Auth's code", async () => {
      auth.signOut.mockResolvedValueOnce({ data: null, error: { code: "FAILED", message: "Nope." } });
      auth.set(signedIn(ALICE));
      const grabbed: Array<ReturnType<typeof useAccount>> = [];
      function Grab({ onValue }: { onValue(v: ReturnType<typeof useAccount>): void }) {
        const value = useAccount();
        useEffect(() => {
          onValue(value);
        });
        return null;
      }
      render(
        <SessionCollectionProvider>
          <Grab onValue={(v) => grabbed.push(v)} />
        </SessionCollectionProvider>,
      );
      const error = await grabbed.at(-1)!.signOut().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AuthError);
      expect((error as AuthError).code).toBe("FAILED");
    });
  });

  describe("leaving without this tab's sign-out", () => {
    it("a sign-out elsewhere or an expired session clears the cache and disposes the store, keeping pending parks", async () => {
      const dispose = vi.spyOn(AccountStore.prototype, "dispose");
      api.load.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
      auth.set(signedIn(ALICE));
      const log: Seen[] = [];
      renderProvider(log);
      await waitFor(() => expect(parksText()).toBe("zion"));
      const aliceStore = log.at(-1)!.store as AccountStore;
      localStorage.setItem(pendingMergeKey(ALICE.id), JSON.stringify(data({ acadia: { collectedAt: OLD } })));
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).not.toBeNull();

      act(() => auth.set({ data: null, isPending: false }));
      expect(screen.getByTestId("status").textContent).toBe("guest");
      expect(parksText()).toBe("");
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
      expect(localStorage.getItem(LAST_USER)).toBeNull();
      expect(dispose.mock.contexts).toContain(aliceStore);
      expect(localStorage.getItem(pendingMergeKey(ALICE.id))).not.toBeNull();
      expect(auth.signOut).not.toHaveBeenCalled();
      dispose.mockRestore();
    });

    it("switching from A to B clears A's cache and disposes A's store", async () => {
      const dispose = vi.spyOn(AccountStore.prototype, "dispose");
      api.load.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
      auth.set(signedIn(ALICE));
      const log: Seen[] = [];
      renderProvider(log);
      await waitFor(() => expect(parksText()).toBe("zion"));
      const aliceStore = log.at(-1)!.store as AccountStore;

      act(() => auth.set(signedIn(BOB)));
      await waitFor(() => expect(api.load).toHaveBeenCalledTimes(2));
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
      expect(dispose.mock.contexts).toContain(aliceStore);
      expect(localStorage.getItem(LAST_USER)).toBe(BOB.id);
      dispose.mockRestore();
    });

    it("a hint that resolves to a guest clears that user's cache and resets the hint", () => {
      localStorage.setItem(LAST_USER, ALICE.id);
      localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
      auth.set({ data: null, isPending: true });
      renderProvider();
      expect(screen.getByTestId("store").textContent).toBe("account");
      act(() => auth.set({ data: null, isPending: false }));
      expect(screen.getByTestId("store").textContent).toBe("guest");
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
      // Pending again (a later session check): the stale hint must not come back.
      act(() => auth.set({ data: null, isPending: true }));
      expect(screen.getByTestId("store").textContent).toBe("guest");
    });

    it("a first session check that fails (offline) keeps showing the hinted user's cache, loading, and clears nothing", async () => {
      localStorage.setItem(LAST_USER, ALICE.id);
      localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ acadia: { collectedAt: OLD } })));
      auth.set({ data: null, isPending: true });
      renderProvider();
      act(() => auth.set({ data: null, isPending: false, error: { status: 0 } }));
      expect(screen.getByTestId("status").textContent).toBe("loading");
      expect(screen.getByTestId("store").textContent).toBe("account");
      expect(parksText()).toBe("zion");
      expect(localStorage.getItem(LAST_USER)).toBe(ALICE.id);
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).not.toBeNull();
      expect(api.load).not.toHaveBeenCalled();

      // A later check that succeeds with no session retires the user as before.
      act(() => auth.set({ data: null, isPending: false, error: null }));
      expect(screen.getByTestId("status").textContent).toBe("guest");
      expect(parksText()).toBe("acadia");
      expect(localStorage.getItem(LAST_USER)).toBeNull();
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
    });

    it("a failed first check that later finds the session keeps the same user's store", async () => {
      localStorage.setItem(LAST_USER, ALICE.id);
      localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
      api.load.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
      auth.set({ data: null, isPending: false, error: { status: 503 } });
      renderProvider();
      expect(screen.getByTestId("status").textContent).toBe("loading");
      expect(parksText()).toBe("zion");
      act(() => auth.set(signedIn(ALICE)));
      expect(screen.getByTestId("status").textContent).toBe("signed-in");
      await waitFor(() => expect(api.load).toHaveBeenCalledTimes(1));
      expect(parksText()).toBe("zion");
    });

    it("a guest stays a guest when a later session check fails", () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ acadia: { collectedAt: OLD } })));
      renderProvider();
      expect(screen.getByTestId("status").textContent).toBe("guest");
      act(() => auth.set({ data: null, isPending: false, error: { status: 0 } }));
      expect(screen.getByTestId("status").textContent).toBe("guest");
      expect(parksText()).toBe("acadia");
    });

    it("a guest stays a guest while a later check is in flight (Better Auth rechecks when the tab comes back)", () => {
      const log: Seen[] = [];
      renderProvider(log);
      expect(screen.getByTestId("status").textContent).toBe("guest");
      log.length = 0;
      act(() => auth.set({ data: null, isPending: true }));
      act(() => auth.set({ data: null, isPending: false }));
      expect(log.map((s) => s.status)).not.toContain("loading");
      expect(screen.getByTestId("status").textContent).toBe("guest");
    });

    it("a 401 from the session check is a confirmed guest", () => {
      localStorage.setItem(LAST_USER, ALICE.id);
      localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
      auth.set({ data: null, isPending: false, error: { status: 401 } });
      renderProvider();
      expect(screen.getByTestId("status").textContent).toBe("guest");
      expect(localStorage.getItem(LAST_USER)).toBeNull();
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).toBeNull();
    });

    it("a hint that resolves to another user keeps the hinted user's cache but drops their store", async () => {
      const dispose = vi.spyOn(AccountStore.prototype, "dispose");
      localStorage.setItem(LAST_USER, ALICE.id);
      localStorage.setItem(AccountStore.cacheKey(ALICE.id), JSON.stringify(data({ zion: { collectedAt: OLD } })));
      auth.set({ data: null, isPending: true });
      const log: Seen[] = [];
      renderProvider(log);
      const hinted = log.at(-1)!.store as AccountStore;
      act(() => auth.set(signedIn(BOB)));
      await waitFor(() => expect(api.load).toHaveBeenCalledTimes(1));
      expect(dispose.mock.contexts).toContain(hinted);
      expect(localStorage.getItem(AccountStore.cacheKey(ALICE.id))).not.toBeNull();
      dispose.mockRestore();
    });
  });

  it("the guest collection never shows stale parks for a frame after a merge and sign-out", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ zion: { collectedAt: OLD } })));
    api.merge.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    const log: Seen[] = [];
    renderProvider(log);
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toBeNull());
    await userEvent.click(screen.getByText("sign out"));
    const asGuest = log.filter((s) => s.status === "guest");
    expect(asGuest.length).toBeGreaterThan(0);
    for (const seen of asGuest) expect(seen.parks).toEqual([]);
  });

  it("a successful merge removes the guest key even when the claim couldn't be written", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data({ zion: { collectedAt: OLD } })));
    const setItem = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k, v) {
      if (k.startsWith("parks-collector:pending-merge:")) throw new Error("QuotaExceededError");
      return setItem.call(this, k, v);
    });
    api.merge.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(api.merge).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toBeNull());
    spy.mockRestore();
  });

  it("useAccount exposes the session user with image defaulting to null", () => {
    auth.set(signedIn({ id: "user-c", name: "Cara", email: "c@example.com", createdAt: new Date(OLD) }));
    renderProvider();
    expect(JSON.parse(screen.getByTestId("user").textContent as string)).toEqual({
      id: "user-c",
      name: "Cara",
      image: null,
      email: "c@example.com",
      createdAt: OLD,
    });
  });

  describe("the park a guest tapped before signing up", () => {
    const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

    it("is saved once, after the signup merge finishes", async () => {
      const guest = { arches: { collectedAt: OLD } };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data(guest)));
      rememberIntent("zion");
      const merge = deferred<CollectionData>();
      api.merge.mockReturnValue(merge.promise);
      auth.set(signedIn(ALICE));
      renderProvider();
      await settle();
      expect(api.putWishlist).not.toHaveBeenCalled();
      merge.resolve(data(guest));
      await waitFor(() => expect(api.putWishlist).toHaveBeenCalledTimes(1));
      expect(api.putWishlist.mock.calls[0][0]).toBe("zion");
      expect(takeIntent()).toBeNull();
      act(() => void window.dispatchEvent(new Event("focus")));
      await settle();
      expect(api.putWishlist).toHaveBeenCalledTimes(1);
    });

    it("is saved after a plain load when there is nothing to merge", async () => {
      rememberIntent("zion");
      auth.set(signedIn(ALICE));
      renderProvider();
      await waitFor(() => expect(api.putWishlist).toHaveBeenCalledTimes(1));
      expect(api.merge).not.toHaveBeenCalled();
    });

    it("is dropped when the account has already collected it", async () => {
      rememberIntent("zion");
      api.load.mockResolvedValue(data({ zion: { collectedAt: OLD } }));
      auth.set(signedIn(ALICE));
      renderProvider();
      await waitFor(() => expect(parksText()).toBe("zion"));
      await settle();
      expect(api.putWishlist).not.toHaveBeenCalled();
      expect(takeIntent()).toBeNull();
    });

    it("is forgotten when they come back from Google still signed out, so nobody else gets it", async () => {
      rememberIntent("zion");
      auth.set({ data: null, isPending: true });
      renderProvider();
      act(() => auth.set({ data: null, isPending: false }));
      expect(screen.getByTestId("status")).toHaveTextContent("guest");
      expect(takeIntent()).toBeNull();
      expect(api.putWishlist).not.toHaveBeenCalled();
      // One tapped from here on, on the way to Google, is kept.
      rememberIntent("arches");
      act(() => auth.set({ data: null, isPending: true }));
      act(() => auth.set({ data: null, isPending: false }));
      expect(takeIntent()).toBe("arches");
    });

    it("survives a session check that fails", async () => {
      rememberIntent("zion");
      auth.set({ data: null, isPending: false, error: { status: 0 } });
      renderProvider();
      expect(takeIntent()).toBe("zion");
    });

    it("is cleared by sign-out", async () => {
      auth.set(signedIn(ALICE));
      renderProvider();
      await settle();
      rememberIntent("zion");
      await userEvent.click(screen.getByText("sign out"));
      expect(takeIntent()).toBeNull();
    });
  });
});
