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
import { signOut as authSignOut, useSession } from "@/lib/auth-client";
import { AccountApiError, accountApi } from "@/lib/collection/account-api";
import { AccountStore } from "@/lib/collection/account-store";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore, STORAGE_KEY } from "@/lib/collection/local-storage-store";

export const SAVE_ERROR_MESSAGE = "Couldn't save that change. Check your connection and try again.";

export type AccountUser = { id: string; name: string; image: string | null; email: string };

export type AccountValue = {
  status: "loading" | "guest" | "signed-in";
  user: AccountUser | null;
  signOut(): Promise<void>;
  refreshUser(): Promise<void>;
};

const AccountContext = createContext<AccountValue | null>(null);

const showSaveError = () => toast.error(SAVE_ERROR_MESSAGE, { id: "collection-save-error" });

function removeGuestCollection(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: nothing to remove.
  }
}

/**
 * Picks the collection store from the session: the device's guest collection
 * when signed out, the account's collection when signed in. On sign-in, a
 * non-empty guest collection is merged into the account once.
 */
export function SessionCollectionProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending, refetch } = useSession();
  const sessionUser = session?.user ?? null;
  const userId = sessionUser?.id ?? null;
  const status: AccountValue["status"] = userId ? "signed-in" : isPending ? "loading" : "guest";

  // Safe during SSR: storage falls back to memory.
  const [guestStore, setGuestStore] = useState(() => new LocalStorageStore());
  // A new store per user id, so one user's cached copy is never shown to another.
  const accountStore = useMemo(
    () => (userId ? new AccountStore(userId, accountApi, { onSaveError: showSaveError }) : null),
    [userId],
  );

  const onSyncError = useCallback(
    (error: unknown) => {
      // The session ended on the server: let the session hook catch up.
      if (error instanceof AccountApiError && error.status === 401) void refetch();
    },
    [refetch],
  );

  // Merge (or load) once per sign-in. The ref survives StrictMode's effect re-run.
  const syncedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!userId || !accountStore) {
      syncedFor.current = null;
      return;
    }
    if (syncedFor.current === userId) return;
    syncedFor.current = userId;

    // Read storage afresh: another tab may have changed it since mount.
    const guest = new LocalStorageStore().getSnapshot().parks;
    const sync =
      Object.keys(guest).length > 0
        ? accountApi.merge(guest).then((merged) => {
            accountStore.replace(merged);
            removeGuestCollection();
            setGuestStore(new LocalStorageStore());
          })
        : accountStore.refresh();
    // On failure the guest collection stays put; the next page load retries.
    sync.catch(onSyncError);
  }, [userId, accountStore, onSyncError]);

  // Pick up changes from other tabs and devices when the tab comes back.
  useEffect(() => {
    if (!accountStore) return;
    const onFocus = () => void accountStore.refresh().catch(onSyncError);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [accountStore, onSyncError]);

  const signOut = useCallback(async () => {
    await authSignOut();
    if (userId) AccountStore.clearCache(userId);
    setGuestStore(new LocalStorageStore());
  }, [userId]);

  const refreshUser = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const name = sessionUser?.name;
  const email = sessionUser?.email;
  const image = sessionUser?.image ?? null;
  const user = useMemo<AccountUser | null>(
    () => (userId ? { id: userId, name: name ?? "", image, email: email ?? "" } : null),
    [userId, name, image, email],
  );

  const value = useMemo<AccountValue>(
    () => ({ status, user, signOut, refreshUser }),
    [status, user, signOut, refreshUser],
  );

  return (
    <AccountContext.Provider value={value}>
      <CollectionProvider store={accountStore ?? guestStore}>{children}</CollectionProvider>
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used within a SessionCollectionProvider");
  return ctx;
}
