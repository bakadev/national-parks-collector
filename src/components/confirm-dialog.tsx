"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  /** The safe way out, which starts focused. */
  keep: string;
  confirm: string;
  onKeep(): void;
  onConfirm(): void;
};

/** One question before something is lost for good. Escape and a click outside keep it. */
export function ConfirmDialog({ open, title, description, keep, confirm, onKeep, onConfirm }: ConfirmDialogProps) {
  const keepRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onKeep()}>
      <DialogContent initialFocus={keepRef} showCloseButton={false} className="gap-4 rounded-[18px] p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-semibold">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button ref={keepRef} type="button" variant="outline" onClick={onKeep} className="h-11 rounded-full px-4 font-semibold sm:flex-1">
            {keep}
          </Button>
          <Button type="button" variant="destructive" onClick={onConfirm} className="h-11 rounded-full px-4 font-semibold sm:flex-1">
            {confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
