"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PARKS } from "@/data/parks";
import { useCollection } from "@/lib/collection/context";
import { getPark } from "@/lib/parks";
import { SHARE_NAME_MAX, cleanShareName, sharePath, shareTitle } from "@/lib/share";
import { cn } from "@/lib/utils";

/** The name typed last time, kept on this device only. */
export const SHARE_NAME_KEY = "parks-collector:share-name";

function storedName(): string {
  try {
    return cleanShareName(window.localStorage.getItem(SHARE_NAME_KEY));
  } catch {
    return "";
  }
}

function ShareBody() {
  const { collected } = useCollection();
  const slugs = [...collected].filter((slug) => getPark(slug));
  const [name, setName] = useState(storedName);
  const [copied, setCopied] = useState(false);
  const nameId = useId();
  const linkId = useId();

  if (slugs.length === 0) {
    return (
      <DialogHeader>
        <DialogTitle>Share your collection</DialogTitle>
        <DialogDescription>Collect your first park, then come back here for a link to share.</DialogDescription>
      </DialogHeader>
    );
  }

  const clean = cleanShareName(name);
  const path = sharePath(slugs, clean);
  const url = `${window.location.origin}${path}`;
  const title = shareTitle(clean);
  const canShare = typeof navigator.share === "function";

  const onName = (value: string) => {
    setName(value);
    setCopied(false);
    try {
      window.localStorage.setItem(SHARE_NAME_KEY, cleanShareName(value));
    } catch {
      // Private mode or a full disk: the name just isn't remembered.
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // No clipboard access: the link is in the field to copy by hand.
      document.getElementById(linkId)?.focus();
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title, text: `${slugs.length} of ${PARKS.length} national parks collected`, url });
    } catch {
      // Dismissed, or sharing isn't allowed here.
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Share your collection</DialogTitle>
        <DialogDescription>
          Anyone with the link sees the {slugs.length} {slugs.length === 1 ? "park" : "parks"} you have collected so
          far. Parks you collect later need a new link.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="text-[13px] font-semibold">
          Your name <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <Input
          id={nameId}
          value={name}
          onChange={(e) => onName(e.target.value)}
          maxLength={SHARE_NAME_MAX}
          autoComplete="given-name"
          placeholder="Shown as “Your name’s collection”"
          className="h-11"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={linkId} className="text-[13px] font-semibold">
          Link
        </label>
        <Input id={linkId} readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="h-11 text-muted-foreground" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        {canShare && (
          <Button type="button" onClick={share} className="h-11 shrink-0 rounded-full sm:flex-1">
            <Share2 aria-hidden />
            Share…
          </Button>
        )}
        <Button
          type="button"
          variant={canShare ? "outline" : "default"}
          onClick={copy}
          className="h-11 shrink-0 rounded-full sm:flex-1"
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
        </Button>
      </div>
      <a
        href={path}
        target="_blank"
        rel="noreferrer"
        className="self-center rounded-sm text-sm font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Preview the shared page ↗
      </a>
    </>
  );
}

/** The share dialog: an optional name, the link, and Share / Copy. */
export function ShareDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogContent className="gap-4 rounded-[18px] p-5 sm:max-w-md">{open && <ShareBody />}</DialogContent>
    </Dialog>
  );
}

/** "Share" button that opens the dialog. */
export function ShareButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className={cn("h-11 shrink-0 rounded-full px-4 font-semibold", className)}
      >
        <Share2 aria-hidden />
        Share
      </Button>
      <ShareDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
