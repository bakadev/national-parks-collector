"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SharedCollectionView } from "../shared-collection-view";
import { friendsSee, type PagePreviewProps } from "./preview-pane";

/**
 * The shared page at full size, as friends will see it. Drawn here rather than opened from the
 * link, so it works before sharing is on and never turns it on.
 */
export function FullPreview({
  page,
  badges,
  named,
  missing,
  open,
  onOpenChange,
}: PagePreviewProps & {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-none md:h-[calc(100dvh-48px)] md:w-[calc(100%-48px)] md:max-w-[1320px] md:rounded-[18px] [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:rounded-full">
        <div className="flex min-h-[60px] flex-col justify-center gap-0.5 border-b border-border py-2.5 pr-16 pl-4 md:pl-6">
          <DialogTitle className="text-base font-semibold">Preview</DialogTitle>
          <DialogDescription>{friendsSee(page, badges, named)}</DialogDescription>
          {missing}
        </div>
        <div
          role="region"
          aria-label="Preview of your shared page"
          tabIndex={0}
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-background outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
        >
          {/* View-only: its links would leave the page being set up. */}
          <div inert>
            <SharedCollectionView {...page} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
