"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAccount } from "@/components/session-collection-provider";
import { useCollection } from "@/lib/collection/context";
import type { CollectionStore } from "@/lib/collection/types";
import { WishlistPrompt } from "./wishlist-prompt";

type WishlistValue = {
  /** Adds or removes a park. A guest is asked to sign up instead. */
  toggle(slug: string): void;
  isWishlisted(slug: string): boolean;
};

const WishlistContext = createContext<WishlistValue | null>(null);

// Reads the store synchronously, so rapid taps each see fresh data.
const flip = (store: CollectionStore, slug: string) =>
  store.setWishlisted?.(slug, !(slug in (store.getSnapshot().wishlist ?? {})));

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { status } = useAccount();
  const { store, wishlisted } = useCollection();
  const [prompt, setPrompt] = useState<{ slug: string | null; open: boolean }>({ slug: null, open: false });
  // Closed (not just hidden) once they stop being a guest, so it can't reappear after sign-out.
  if (prompt.open && status !== "guest") setPrompt({ ...prompt, open: false });

  // Parks tapped before the session was known. A second tap on one cancels the first.
  const waiting = useRef(new Set<string>());
  useEffect(() => {
    if (status === "loading" || waiting.current.size === 0) return;
    const slugs = [...waiting.current];
    waiting.current.clear();
    if (status === "signed-in") slugs.forEach((slug) => flip(store, slug));
    else setPrompt({ slug: slugs[slugs.length - 1], open: true });
  }, [status, store]);

  const toggle = useCallback(
    (slug: string) => {
      if (status === "signed-in") flip(store, slug);
      else if (status === "guest") setPrompt({ slug, open: true });
      else if (!waiting.current.delete(slug)) waiting.current.add(slug);
    },
    [status, store],
  );
  const isWishlisted = useCallback((slug: string) => wishlisted.has(slug), [wishlisted]);
  const value = useMemo(() => ({ toggle, isWishlisted }), [toggle, isWishlisted]);

  return (
    <WishlistContext.Provider value={value}>
      {children}
      <WishlistPrompt {...prompt} onOpenChange={(open) => setPrompt((p) => ({ ...p, open }))} />
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistValue {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used within a WishlistProvider");
  return ctx;
}
