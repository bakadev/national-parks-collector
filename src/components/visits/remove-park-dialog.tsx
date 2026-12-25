"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getPark } from "@/lib/parks";

export type RemovePark = { slug: string; visits: number };

type RemoveParkDialogProps = {
  /** Kept while closing, so the question stays readable. */
  park: RemovePark | null;
  open: boolean;
  onKeep(): void;
  onRemove(park: RemovePark): void;
};

/** Asks before a park is removed along with its visits. */
export function RemoveParkDialog({ park, open, onKeep, onRemove }: RemoveParkDialogProps) {
  const keep = useRef<HTMLButtonElement>(null);
  if (!park) return null;
  const name = getPark(park.slug)?.name ?? park.slug;
  const what = park.visits === 1 ? "Your visit and its note" : `Your ${park.visits} visits and their notes`;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onKeep()}>
      <DialogContent initialFocus={keep} showCloseButton={false} className="gap-4 rounded-[18px] p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-semibold">Remove {name}?</DialogTitle>
          <DialogDescription>{what} will be deleted too. This can’t be undone.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button ref={keep} type="button" variant="outline" onClick={onKeep} className="h-11 rounded-full px-4 font-semibold sm:flex-1">
            Keep {name}
          </Button>
          <Button type="button" variant="destructive" onClick={() => onRemove(park)} className="h-11 rounded-full px-4 font-semibold sm:flex-1">
            Remove park
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
