"use client";

import type { ReactNode } from "react";
import { SignUpNudges } from "@/components/nudge/sign-up-sheet";
import { SessionCollectionProvider } from "@/components/session-collection-provider";
import { VisitsProvider } from "@/components/visits/visits-context";
import { WishlistProvider } from "@/components/wishlist/wishlist-context";
import { Toaster } from "@/components/ui/sonner";

// Clears the phone tab bar (66px + its safe-area padding) with the usual 16px gap.
// Sonner's phone layout starts at 600px; the tab bar shows below 768px, so the
// desktop offset clears it too. On wider screens this only lifts toasts a little.
const ABOVE_TAB_BAR = "calc(82px + max(18px, env(safe-area-inset-bottom)))";

/** The client-side providers every page shares: session-aware collection, wishlist, celebrations, toasts. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <>
      <SessionCollectionProvider>
        <VisitsProvider>
          <WishlistProvider>
            <SignUpNudges>{children}</SignUpNudges>
          </WishlistProvider>
        </VisitsProvider>
      </SessionCollectionProvider>
      <Toaster offset={{ bottom: ABOVE_TAB_BAR }} mobileOffset={{ bottom: ABOVE_TAB_BAR }} />
    </>
  );
}
