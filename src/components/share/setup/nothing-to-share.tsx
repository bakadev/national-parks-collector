"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Patch } from "@/components/patch";
import { getPark } from "@/lib/parks";
import { linkClass } from "../shared-collection-view";
import { useLiveShare } from "../use-live-share";
import { LinkControls } from "./link-controls";

/** Before the first park: an invitation, not an empty share. */
export function NothingToShare({ children }: { children?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <span aria-hidden>
        <Patch slug="zion" name={getPark("zion")!.name} collected={false} size="lg" />
      </span>
      <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">Nothing to share yet</h1>
      <p className="max-w-[36ch] text-[15px] text-muted-foreground">
        Collect your first park and it’ll be ready to show off here.
      </p>
      <Link href="/" className={linkClass}>
        Open the map
      </Link>
      {children}
    </div>
  );
}

/** The same for an account, whose link may still be on from before. */
export function AccountNothingToShare() {
  const live = useLiveShare();
  return (
    <NothingToShare>
      {live.share && live.share.state !== "new" && (
        <div className="mt-6 flex w-full flex-col gap-2.5 text-left">
          <h2 className="text-base font-semibold">Your link</h2>
          <LinkControls live={live} />
        </div>
      )}
    </NothingToShare>
  );
}
