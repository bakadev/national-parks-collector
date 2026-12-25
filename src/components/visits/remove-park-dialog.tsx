"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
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
  if (!park) return null;
  const name = getPark(park.slug)?.name ?? park.slug;
  const what = park.visits === 1 ? "Your visit and its note" : `Your ${park.visits} visits and their notes`;
  return (
    <ConfirmDialog
      open={open}
      title={`Remove ${name}?`}
      description={`${what} will be deleted too. This can’t be undone.`}
      keep={`Keep ${name}`}
      confirm="Remove park"
      onKeep={onKeep}
      onConfirm={() => onRemove(park)}
    />
  );
}
