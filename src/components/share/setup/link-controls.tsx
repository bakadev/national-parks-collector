"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import type { ShareState } from "@/lib/share";
import type { LiveShare } from "../use-live-share";
import { rowClass, rowsClass } from "./page-switches";

const STATE_NOTE: Record<ShareState, string> = {
  on: "Anyone with the link can see your page",
  new: "Turns on when you copy or share",
  off: "Nobody can open your link",
};

const ASK = {
  off: {
    title: "Turn off sharing?",
    text: "Every link you’ve sent stops working. Turn sharing back on and the same links work again.",
    yes: "Turn off",
  },
  reset: {
    title: "Reset your link?",
    text: "Every link you’ve sent stops working for good. You’ll get a new one to share.",
    yes: "Reset link",
  },
} as const;

/** The sharing switch and Reset, with what each does said before it happens. */
export function LinkControls({ live }: { live: LiveShare }) {
  const { share, busy, failed, setEnabled, reset } = live;
  const id = useId();
  // The question stays readable while its dialog closes.
  const [ask, setAsk] = useState<{ what: keyof typeof ASK; open: boolean }>({ what: "off", open: false });
  if (!share) return null;
  const { title, text, yes } = ASK[ask.what];
  const close = () => setAsk((a) => ({ ...a, open: false }));

  return (
    <>
      <div className={rowsClass}>
        <div className={rowClass}>
          <div className="flex-1">
            <label htmlFor={`${id}-on`} className="block text-[15px]">
              Sharing
            </label>
            <p id={`${id}-note`} className="text-[13px] text-muted-foreground">
              {STATE_NOTE[share.state]}
            </p>
          </div>
          <Switch
            id={`${id}-on`}
            aria-describedby={`${id}-note`}
            checked={share.state === "on"}
            disabled={busy}
            onCheckedChange={(on) => (on ? setEnabled(true) : setAsk({ what: "off", open: true }))}
            className="after:-inset-y-3.5"
          />
        </div>
        {share.state !== "new" && (
          <div className={rowClass}>
            <div className="flex-1">
              <p className="text-[15px]">Reset link</p>
              <p className="text-[13px] text-muted-foreground">Stops the old one for good</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              aria-label="Reset link"
              onClick={() => setAsk({ what: "reset", open: true })}
              className="-mr-2 h-11 rounded-full px-4 font-semibold text-destructive hover:text-destructive"
            >
              Reset
            </Button>
          </div>
        )}
      </div>
      {(failed === "enabled" || failed === "reset") && (
        <p role="alert" className="text-sm text-destructive">
          Couldn’t save that change. Try again.
        </p>
      )}
      <Dialog open={ask.open} onOpenChange={(open) => !open && close()}>
        <DialogContent className="gap-4 rounded-[18px] p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{text}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                close();
                if (ask.what === "off") setEnabled(false);
                else reset();
              }}
              className="h-11 rounded-full px-4 font-semibold sm:flex-1"
            >
              {yes}
            </Button>
            <Button type="button" variant="outline" onClick={close} className="h-11 rounded-full px-4 font-semibold sm:flex-1">
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
