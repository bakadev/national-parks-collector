"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { useAccount } from "@/components/session-collection-provider";
import { CollectionControls } from "./collection-controls";
import { parseGroupBy, parseShow, type GroupBy, type Show } from "./group-parks";
import { ParkDialog } from "./park-dialog";
import { PatchGrid, type ParkWindow } from "./patch-grid";

type ViewProps = {
  group: GroupBy;
  show: Show;
  showWishlist?: boolean;
  /** The session is still loading, so an empty list may only mean "not known yet". */
  pending?: boolean;
  parkWindow?: ParkWindow;
  onGroupChange: (group: GroupBy) => void;
  onShowChange: (show: Show) => void;
};

function PatchesView({ group, show, showWishlist = false, pending, parkWindow, onGroupChange, onShowChange }: ViewProps) {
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
      <PatchGrid group={group} show={show} pending={pending} parkWindow={parkWindow} />
    </section>
  );
}

/**
 * The park window's address, `?park=zion`. It is set with the History API, which Next's `useSearchParams`
 * follows, so the window opens at once instead of waiting for the server.
 */
function useParkWindow(params: URLSearchParams, pathname: string) {
  const slug = params.get("park");
  const search = params.toString();
  // Whether the entry before this one is the same page with the window closed. Not so for a pasted address.
  const cameFromHere = useRef(false);
  const lastSlug = useRef(slug);
  useEffect(() => {
    if (slug && !lastSlug.current) cameFromHere.current = true;
    if (!slug) cameFromHere.current = false;
    lastSlug.current = slug;
  }, [slug]);

  const parkWindow = useMemo<ParkWindow>(() => {
    const href = (park: string) => {
      const query = new URLSearchParams(search);
      query.set("park", park);
      return `${pathname}?${query}`;
    };
    return { href, open: (park) => window.history.pushState(null, "", href(park)) };
  }, [pathname, search]);

  const close = useCallback(() => {
    if (cameFromHere.current) return window.history.back();
    const query = new URLSearchParams(search);
    query.delete("park");
    window.history.replaceState(null, "", query.size > 0 ? `${pathname}?${query}` : pathname);
  }, [pathname, search]);

  return { slug, parkWindow, close };
}

/** Reads "group", "show" and "park" from the query and writes changes back. */
function PatchesWithQuery() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { status } = useAccount();
  const { slug, parkWindow, close } = useParkWindow(params, pathname);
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
    <>
      <PatchesView
        parkWindow={parkWindow}
        group={group}
        show={show}
        showWishlist={status === "signed-in"}
        pending={show === "wishlist" && status === "loading"}
        onGroupChange={(g) => update({ group: g, show })}
        onShowChange={(s) => update({ group, show: s })}
      />
      <ParkDialog slug={slug} onClose={close} onReopen={parkWindow.open} />
    </>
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
