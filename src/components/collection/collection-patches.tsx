"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CollectionControls } from "./collection-controls";
import { parseGroupBy, parseShow, type GroupBy, type Show } from "./group-parks";
import { PatchGrid } from "./patch-grid";

type ViewProps = {
  group: GroupBy;
  show: Show;
  onGroupChange: (group: GroupBy) => void;
  onShowChange: (show: Show) => void;
};

function PatchesView({ group, show, onGroupChange, onShowChange }: ViewProps) {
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
          onGroupChange={onGroupChange}
          onShowChange={onShowChange}
          className="max-md:w-full"
        />
      </div>
      <PatchGrid group={group} show={show} />
    </section>
  );
}

/** Reads "group" and "show" from the query and writes changes back with `router.replace`. */
function PatchesWithQuery() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const group = parseGroupBy(params.get("group"));
  const show = parseShow(params.get("show"));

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
