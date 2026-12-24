"use client";

import { useMemo } from "react";
import { SignInButton } from "@/components/account/sign-in-button";
import { useAccount } from "@/components/session-collection-provider";
import { useCollection } from "@/lib/collection/context";
import { WISHLIST_LABEL } from "@/lib/wishlist";
import { newestParks, PatchStrip, StripBox, StripSection } from "./patch-strip";

/** The parks someone wants to visit, newest first. Guests see an invitation to sign up instead. */
export function WishlistSection() {
  const { status } = useAccount();
  const { data } = useCollection();
  const parks = useMemo(
    () => newestParks(Object.entries(data.wishlist ?? {}).map(([slug, w]) => [slug, w.addedAt])),
    [data],
  );

  if (parks.length > 0) {
    return (
      <StripSection id="wishlist" title={WISHLIST_LABEL} link={{ href: "/collection?show=wishlist", label: "See all →" }}>
        <PatchStrip parks={parks} collected={false} labelledBy="wishlist-title" />
      </StripSection>
    );
  }
  return (
    <StripSection id="wishlist" title={WISHLIST_LABEL}>
      {/* Empty while the session loads, so the wrong message never flashes. */}
      <StripBox>
        {status === "signed-in" && <p>Tap the bookmark on any park to save it here.</p>}
        {status === "guest" && (
          <>
            <p>Keep a list of the parks you want to visit next.</p>
            <SignInButton label="Sign up free" className="w-auto px-5" />
          </>
        )}
      </StripBox>
    </StripSection>
  );
}
