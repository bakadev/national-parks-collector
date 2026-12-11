"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAccount } from "@/components/session-collection-provider";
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

function GuestShareBody() {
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
      await navigator.share({
        title,
        text: `${slugs.length} of ${PARKS.length} national parks collected`,
        url,
      });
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
        <Input
          id={linkId}
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 text-muted-foreground"
        />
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

type LiveShare = { code: string; enabled: boolean };

const jsonHeaders = { "content-type": "application/json" };

async function callShare(init?: RequestInit): Promise<LiveShare> {
  const res = await fetch("/api/me/share", { cache: "no-store", ...init });
  if (!res.ok) throw new Error(`share ${res.status}`);
  return (await res.json()) as LiveShare;
}

/** A signed-in user's live link: shows what their collection is now, until sharing is turned off. */
function AccountShareBody() {
  const [share, setShare] = useState<LiveShare | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const linkId = useId();
  const last = useRef<RequestInit | undefined>(undefined);

  const run = useCallback((init?: RequestInit) => {
    last.current = init;
    setFailed(false);
    setBusy(true);
    callShare(init)
      .then(setShare)
      .catch(() => setFailed(true))
      .finally(() => setBusy(false));
  }, []);

  useEffect(() => {
    // Loads the link once when the dialog opens.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    run();
  }, [run]);

  const header = (description: string) => (
    <DialogHeader>
      <DialogTitle>Share your collection</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
  );

  if (failed) {
    return (
      <>
        {header("Anyone with your link can see your collection.")}
        <p role="alert" className="text-sm text-destructive">
          Couldn’t load your link.
        </p>
        <Button type="button" variant="outline" onClick={() => run(last.current)} className="h-11 rounded-full">
          Try again
        </Button>
      </>
    );
  }

  if (!share) {
    return (
      <>
        {header("Anyone with your link can see your collection.")}
        <p className="text-sm text-muted-foreground">Loading your link…</p>
      </>
    );
  }

  if (!share.enabled) {
    return (
      <>
        {header("Anyone with your link can see your collection, and it stays up to date as you collect.")}
        <p className="text-sm font-semibold">Sharing is off</p>
        <Button
          type="button"
          disabled={busy}
          onClick={() =>
            run({
              method: "PATCH",
              headers: jsonHeaders,
              body: JSON.stringify({ enabled: true }),
            })
          }
          className="h-11 rounded-full"
        >
          Turn on sharing
        </Button>
      </>
    );
  }

  const path = `/c/${share.code}`;
  const url = `${window.location.origin}${path}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // No clipboard access: the link is in the field to copy by hand.
      document.getElementById(linkId)?.focus();
    }
  };

  return (
    <>
      {header("Anyone with the link sees your collection as it is now, and it stays up to date as you collect.")}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={linkId} className="text-[13px] font-semibold">
          Link
        </label>
        <Input
          id={linkId}
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 text-muted-foreground"
        />
      </div>
      <Button type="button" onClick={copy} className="h-11 shrink-0 rounded-full">
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
      </Button>
      <a
        href={path}
        target="_blank"
        rel="noopener"
        className="self-center rounded-sm text-sm font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Preview the shared page ↗
      </a>
    </>
  );
}

function ShareBody() {
  const { status } = useAccount();
  if (status === "signed-in") return <AccountShareBody />;
  return <GuestShareBody />;
}

/** The share dialog: a guest's name and link, or a signed-in user's live link. */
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
