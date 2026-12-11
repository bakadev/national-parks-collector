import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountStore } from "@/lib/collection/account-store";
import { STORAGE_KEY } from "@/lib/collection/local-storage-store";
import type { CollectionData } from "@/lib/collection/types";

type User = { id: string; name: string; email: string; image?: string | null };
type SessionState = { data: { user: User } | null; isPending: boolean };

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
    signOut: vi.fn(async () => set({ data: null, isPending: false })),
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
  };
});

const api = vi.hoisted(() => ({
  load: vi.fn(),
  put: vi.fn(),
  remove: vi.fn(),
  merge: vi.fn(),
}));

vi.mock("@/lib/collection/account-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/collection/account-api")>()),
  accountApi: api,
}));

const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { AccountApiError } from "@/lib/collection/account-api";
import { useCollection } from "@/lib/collection/context";
import { SessionCollectionProvider, useAccount } from "./session-collection-provider";

const OLD = "2026-01-01T00:00:00.000Z";
const data = (parks: CollectionData["parks"]): CollectionData => ({ version: 1, parks });
const ALICE: User = { id: "user-a", name: "Alice", email: "a@example.com", image: null };
const BOB: User = { id: "user-b", name: "Bob", email: "b@example.com", image: "https://img/b.png" };

const signedIn = (user: User): SessionState => ({ data: { user }, isPending: false });

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Seen = { status: string; userId: string | null; parks: string[] };

function Probe({ log }: { log?: Seen[] }) {
  const { collected, store } = useCollection();
  const account = useAccount();
  const parks = [...collected].sort();
  log?.push({ status: account.status, userId: account.user?.id ?? null, parks });
  return (
    <div>
      <span data-testid="status">{account.status}</span>
      <span data-testid="user">{account.user ? JSON.stringify(account.user) : ""}</span>
      <span data-testid="parks">{parks.join(",")}</span>
      <button onClick={() => store.setCollected("zion", true)}>collect zion</button>
      <button onClick={() => void account.signOut()}>sign out</button>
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
    auth.set({ data: null, isPending: false });
    auth.refetch.mockClear();
    auth.signOut.mockClear();
    toast.error.mockClear();
    for (const fn of Object.values(api)) fn.mockReset();
    api.load.mockResolvedValue(data({}));
    api.put.mockResolvedValue(undefined);
    api.remove.mockResolvedValue(undefined);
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

  it("signed in with guest parks: keeps the guest key when the merge fails", async () => {
    const guest = { zion: { collectedAt: OLD } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data(guest)));
    api.merge.mockRejectedValue(new AccountApiError(500));
    auth.set(signedIn(ALICE));
    renderProvider();
    await waitFor(() => expect(api.merge).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string)).toEqual(data(guest));
    // The account is the source of truth while signed in: the guest parks aren't shown.
    expect(parksText()).toBe("");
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
      "Couldn't save that change. Check your connection and try again.",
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

  it("useAccount exposes the session user with image defaulting to null", () => {
    auth.set(signedIn({ id: "user-c", name: "Cara", email: "c@example.com" }));
    renderProvider();
    expect(JSON.parse(screen.getByTestId("user").textContent as string)).toEqual({
      id: "user-c",
      name: "Cara",
      image: null,
      email: "c@example.com",
    });
  });
});
