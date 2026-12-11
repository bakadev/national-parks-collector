"use client";

import type { ReactNode } from "react";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { SessionCollectionProvider } from "@/components/session-collection-provider";
import { Toaster } from "@/components/ui/sonner";

/** The client-side providers every page shares: session-aware collection, celebrations, toasts. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <>
      <SessionCollectionProvider>
        <CelebrationProvider>{children}</CelebrationProvider>
      </SessionCollectionProvider>
      <Toaster />
    </>
  );
}
