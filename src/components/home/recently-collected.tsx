"use client";

import { useMemo } from "react";
import { useCollection } from "@/lib/collection/context";
import { newestParks, PatchStrip, StripBox, StripSection } from "./patch-strip";

/** The newest patches. */
export function RecentlyCollected() {
  const { data } = useCollection();
  const recent = useMemo(
    () => newestParks(Object.entries(data.parks).map(([slug, p]) => [slug, p.collectedAt])),
    [data],
  );

  return (
    <StripSection id="recently-collected" title="Recently collected" link={{ href: "/collection", label: "See all patches →" }}>
      {recent.length === 0 ? (
        <StripBox>
          <p>Collect your first park from the map or search.</p>
        </StripBox>
      ) : (
        <PatchStrip parks={recent} collected labelledBy="recently-collected-title" />
      )}
    </StripSection>
  );
}
