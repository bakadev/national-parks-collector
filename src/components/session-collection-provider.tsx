"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { deleteUser, signOut as authSignOut, useSession } from "@/lib/auth-client";
import { AccountApiError, accountApi } from "@/lib/collection/account-api";
import { AccountStore } from "@/lib/collection/account-store";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore, STORAGE_KEY } from "@/lib/collection/local-storage-store";
import type { CollectionData } from "@/lib/collection/types";
import { clearIntent, takeIntent } from "@/lib/wishlist-intent";

export const SAVE_ERROR_MESSAGE = "Couldn’t save that change. Check your connection and try again.";

/** Shown when guest parks meet an account that already existed: they are discarded, never merged. */
export const EXISTING_ACCOUNT_MESSAGE =
  "You already have a collection, so parks picked while signed out weren’t added.";

/** The id (only) of the last signed-in user, so their cached copy paints before the session loads. */
export const LAST_USER_KEY = "parks-collector:last-user";

/** Guest parks claimed by a user whose merge hasn't succeeded yet. */
export const pendingMergeKey = (userId: string) => `parks-collector:pending-merge:${userId}`;

/** A refusal from Better Auth, keeping its error code (for example SESSION_EXPIRED). */
export class AuthError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

export type AccountUser = {
  id: string;
  name: string;
  image: string | null;
  email: string;
  /** When the account was made (ISO), when known. */
  createdAt?: string | null;
};

export type AccountValue = {
  status: "loading" | "guest" | "signed-in";
  user: AccountUser | null;
  /** Signed in, and this account's parks have been asked for at least once, whether or not that worked. */
  ready: boolean;
  signOut(): Promise<void>;
  /** Deletes the account. Rejects with an `AuthError` (with Better Auth's `code`) when refused. */
  deleteAccount(): Promise<void>;
  refreshUser(): Promise<void>;
};

type Parks = CollectionData["parks"];
type Held = { id: string; store: AccountStore } | null;

const AccountContext = createContext<AccountValue | null>(null);

const showSaveError = () => toast.error(SAVE_ERROR_MESSAGE, { id: "collection-save-error" });

const hold = (id: string | null): Held =>
  id ? { id, store: new AccountStore(id, accountApi, { onSaveError: showSaveError }) } : null;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readItem(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeItem(key: string, value: string): boolean {
  try {
    const s = storage();
    s?.setItem(key, value);
    return !!s;
  } catch {
    return false;
  }
}

function removeItem(key: string): void {
  try {
    storage()?.removeItem(key);
  } catch {
    // Storage unavailable: nothing to remove.
  }
}

/** Sanitized parks stored under `key` (empty when missing or invalid). */
const readParks = (key: string): Parks => new LocalStorageStore(undefined, key).getSnapshot().parks;

/** Both sets of parks, keeping the earliest date for a park in both. */
function union(a: Parks, b: Parks): Parks {
  const out: Parks = { ...a };
  for (const [slug, park] of Object.entries(b)) {
    const prev = out[slug];
    if (!prev || Date.parse(park.collectedAt) < Date.parse(prev.collectedAt)) out[slug] = park;
  }
  return out;
}

const isUnauthorized = (error: unknown) => error instanceof AccountApiError && error.status === 401;

/** The server's refusal to merge guest parks into an account that existed before this sign-in. */
const isExistingAccount = (error: unknown) =>
  error instanceof AccountApiError && error.status === 409 && error.code === "existing_account";

/**
 * Brings a just-signed-in account up to date. Guest parks are first claimed
 * for this user (moved to their pending-merge key), so they never reappear as
 * the device's guest collection or merge into someone else's account; the
 * claim is cleared once a merge succeeds, and retried on the next sign-in
 * otherwise. Only a brand-new account takes guest parks: when the server says
 * the account already existed, they are discarded with a note and the account
 * is loaded unchanged. With nothing to merge, the account is simply loaded.
 */
async function syncAccount(userId: string, store: AccountStore, onError: (e: unknown) => void) {
  const pendingKey = pendingMergeKey(userId);
  const guest = readParks(STORAGE_KEY);
  const parks = union(readParks(pendingKey), guest);
  if (Object.keys(parks).length === 0) return store.refresh().catch(onError);

  if (Object.keys(guest).length > 0 && writeItem(pendingKey, JSON.stringify({ version: 1, parks }))) {
    removeItem(STORAGE_KEY);
  }
  try {
    store.replace(await accountApi.merge(parks));
    removeItem(pendingKey);
    // Merged into the account: the guest copy must go even if the claim couldn't be written.
    removeItem(STORAGE_KEY);
  } catch (error) {
    if (isExistingAccount(error)) {
      removeItem(pendingKey);
      removeItem(STORAGE_KEY);
      toast.message(EXISTING_ACCOUNT_MESSAGE, { id: "guest-parks-discarded" });
      await store.refresh().catch(onError);
      return;
    }
    onError(error);
    if (!isUnauthorized(error)) await store.refresh().catch(onError);
  }
}

/**
 * Picks the collection store from the session: the device's guest collection
 * when signed out, the account's collection when signed in. While the session
 * loads, the last signed-in user's cached copy is shown, if there is one.
 */
export function SessionCollectionProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending, error: sessionError, refetch } = useSession();
  const sessionUser = session?.user ?? null;
  const userId = sessionUser?.id ?? null;
  // Signed out only on an answer that says so. A first session check that failed (offline,
  // 5xx) proves nothing, so the device stays "loading", clearing nothing, until one succeeds;
  // once a check has answered, a later one that fails or is still in flight (Better Auth rechecks
  // when the tab comes back, and calls a signed-out recheck pending) changes nothing either.
  const [answered, setAnswered] = useState(false);
  const answeredNow = !isPending && (!!session || !sessionError || sessionError.status === 401);
  if (answeredNow && !answered) setAnswered(true);
  const confirmedGuest = !userId && (answered || answeredNow);
  const status: AccountValue["status"] = userId ? "signed-in" : confirmedGuest ? "guest" : "loading";

  // Safe during SSR: storage falls back to memory, and the hint reads as absent.
  const [guestStore, setGuestStore] = useState(() => new LocalStorageStore());
  const [hint, setHint] = useState(() => readItem(LAST_USER_KEY));
  // The hint only bridges the first session check: once the session is known, it is dropped
  // (during render, like the store), so a later check can never bring back a stale user.
  // A failed check keeps it, showing that user's cached copy until a check succeeds.
  if (hint !== null && (userId || confirmedGuest)) setHint(null);
  const storeId = userId ?? (confirmedGuest ? null : hint);

  // One AccountStore per user id, never reused for another id. Replaced during
  // render (not in an effect), so a frame with the wrong user's store is never committed.
  const [held, setHeld] = useState<Held>(() => hold(storeId));
  let current = held;
  let guest = guestStore;
  if ((held?.id ?? null) !== storeId) {
    current = hold(storeId);
    setHeld(current);
    // The guest collection is handed back fresh, so it never paints parks a merge
    // (or another tab) removed while it was out of view.
    if (!current) {
      guest = new LocalStorageStore();
      setGuestStore(guest);
    }
  }
  // The store for a confirmed session only (not a hint).
  const accountStore = userId && current?.id === userId ? current.store : null;

  // A store that is no longer shown is retired, whatever replaced it.
  const shownStore = current?.store ?? null;
  const lastStore = useRef<AccountStore | null>(null);
  useEffect(() => {
    if (lastStore.current && lastStore.current !== shownStore) lastStore.current.dispose();
    lastStore.current = shownStore;
  }, [shownStore]);

  const onSyncError = useCallback(
    (error: unknown) => {
      // The session ended on the server: let the session hook catch up.
      if (isUnauthorized(error)) void refetch();
    },
    [refetch],
  );

  // When a user leaves by any route (sign-out here or in another tab, an expired
  // session, another account), their cached copy is cleared, so a shared device
  // doesn't keep showing their parks. Pending merges stay for their next sign-in.
  const confirmedId = useRef<string | null>(null);
  useEffect(() => {
    const prev = confirmedId.current;
    if (userId) {
      if (prev && prev !== userId) AccountStore.clearCache(prev);
      confirmedId.current = userId;
      writeItem(LAST_USER_KEY, userId);
    } else if (confirmedGuest) {
      // Signed out, or the last user's hint resolved to a guest: either way their session is gone.
      const gone = prev ?? readItem(LAST_USER_KEY);
      if (gone) AccountStore.clearCache(gone);
      confirmedId.current = null;
      removeItem(LAST_USER_KEY);
      // A guest on arrival didn't finish signing in: the next person to sign in here isn't given their park.
      clearIntent();
    }
  }, [userId, confirmedGuest]);

  // Merge (or load) once per sign-in. The ref survives StrictMode's effect re-run.
  const syncedFor = useRef<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  useEffect(() => {
    if (!userId || !accountStore) {
      if (!userId) syncedFor.current = null;
      return;
    }
    if (syncedFor.current === userId) return;
    syncedFor.current = userId;
    void syncAccount(userId, accountStore, onSyncError).then(() => {
      // Only now is it known which parks the account holds: the store ignores a collected one.
      const tapped = takeIntent();
      if (tapped) accountStore.setWishlisted(tapped, true);
      setLoadedFor(userId);
    });
  }, [userId, accountStore, onSyncError]);

  // Pick up changes from other tabs and devices when the tab comes back.
  useEffect(() => {
    if (!accountStore) return;
    const onFocus = () => void accountStore.refresh().catch(onSyncError);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [accountStore, onSyncError]);

  /** Retires this user's store and cached copy at once, before the session hook catches up. */
  const forgetUser = useCallback(() => {
    accountStore?.dispose();
    if (userId) AccountStore.clearCache(userId);
    removeItem(LAST_USER_KEY);
    clearIntent();
  }, [accountStore, userId]);

  const signOut = useCallback(async () => {
    const { error } = await authSignOut();
    if (error) throw new AuthError(error.message ?? "Couldn’t sign out", error.code);
    forgetUser();
  }, [forgetUser]);

  const deleteAccount = useCallback(async () => {
    const { error } = await deleteUser();
    if (error) throw new AuthError(error.message ?? "Couldn’t delete the account", error.code);
    // Deleted for good: the claimed guest parks must not outlive the account either.
    forgetUser();
    if (userId) removeItem(pendingMergeKey(userId));
    // The account is gone whatever happens next: let the session hook catch up
    // in the background, so a failed refetch never reads as a failed deletion.
    void refetch().catch(() => {});
  }, [forgetUser, refetch, userId]);

  const refreshUser = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const name = sessionUser?.name;
  const email = sessionUser?.email;
  const image = sessionUser?.image ?? null;
  // A Date from Better Auth, made a string so the user object below stays the same between checks.
  const joined = new Date(sessionUser?.createdAt ?? NaN);
  const createdAt = Number.isNaN(joined.getTime()) ? null : joined.toISOString();
  const user = useMemo<AccountUser | null>(
    () => (userId ? { id: userId, name: name ?? "", image, email: email ?? "", createdAt } : null),
    [userId, name, image, email, createdAt],
  );

  const ready = userId !== null && loadedFor === userId;
  const value = useMemo<AccountValue>(
    () => ({ status, user, ready, signOut, deleteAccount, refreshUser }),
    [status, user, ready, signOut, deleteAccount, refreshUser],
  );

  return (
    <AccountContext.Provider value={value}>
      <CollectionProvider store={current?.store ?? guest}>{children}</CollectionProvider>
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used within a SessionCollectionProvider");
  return ctx;
}
