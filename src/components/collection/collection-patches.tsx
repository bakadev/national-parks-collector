"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useAccount } from "@/components/session-collection-provider";
import { CollectionControls } from "./collection-controls";
import { parseGroupBy, parseShow, type GroupBy, type Show } from "./group-parks";
import { PatchGrid } from "./patch-grid";

type ViewProps = {
  group: GroupBy;
  show: Show;
  showWishlist?: boolean;
  /** The session is still loading, so an empty list may only mean "not known yet". */
  pending?: boolean;
  onGroupChange: (group: GroupBy) => void;
  onShowChange: (show: Show) => void;
};

function PatchesView({ group, show, showWishlist = false, pending, onGroupChange, onShowChange }: ViewProps) {
  return (
    <section aria-labelledby="patches-title" className="flex flex-col gap-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2
          id="patches-title"
          className="font-display text-[26px] font-semibold tracking-[0.02em] max-md:sr-only"
        >
          Patches
        </h2>
        <CollectionControls
          group={group}
          show={show}
          showWishlist={showWishlist}
          onGroupChange={onGroupChange}
          onShowChange={onShowChange}
          className="max-md:w-full"
        />
      </div>
      <PatchGrid group={group} show={show} pending={pending} />
    </section>
  );
}

/** Reads "group" and "show" from the query and writes changes back with `router.replace`. */
function PatchesWithQuery() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { status } = useAccount();
  const group = parseGroupBy(params.get("group"));
  const show = parseShow(params.get("show"), status !== "guest");

  const update = (next: { group: GroupBy; show: Show }) => {
    const query = new URLSearchParams(params.toString());
    // Defaults stay out of the URL.
    if (next.group === "az") query.delete("group");
    else query.set("group", next.group);
    if (next.show === "all") query.delete("show");
    else query.set("show", next.show);
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <PatchesView
      group={group}
      show={show}
      showWishlist={status === "signed-in"}
      pending={show === "wishlist" && status === "loading"}
      onGroupChange={(g) => update({ group: g, show })}
      onShowChange={(s) => update({ group, show: s })}
    />
  );
}

const noop = () => {};

/**
 * Group by / Show controls and the patch grid. The prerendered HTML is the default view (A–Z, all
 * 63, uncollected); the query-driven view takes over on the client.
 */
export function CollectionPatches() {
  return (
    <Suspense fallback={<PatchesView group="az" show="all" onGroupChange={noop} onShowChange={noop} />}>
      <PatchesWithQuery />
    </Suspense>
  );
}
