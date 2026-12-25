"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const buttonClass = "h-[46px] flex-1 rounded-full px-4 text-[15px] font-semibold";

/** Copy, and Share where the device has a share menu. */
export function SendButtons({ copied, onCopy, onShare }: { copied: boolean; onCopy(): void; onShare(): void }) {
  // Rendered only in the browser, once the collection is known.
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <div className="flex gap-2.5">
      <Button type="button" variant={canShare ? "outline" : "default"} onClick={onCopy} className={buttonClass}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
      </Button>
      {canShare && (
        <Button type="button" onClick={onShare} className={buttonClass}>
          <Share2 aria-hidden />
          Share
        </Button>
      )}
    </div>
  );
}

/** Shown when the link just sent turned out to be an old one. */
export function LinkReplaced() {
  return (
    <p role="alert" className="text-sm font-semibold text-destructive">
      Your link was reset, so the one you just used won’t open. Send this new one.
    </p>
  );
}

/** The link itself, for copying by hand. */
export function LinkField({ id, url, className }: { id: string; url: string; className?: string }) {
  return (
    <Input
      id={id}
      aria-label="Link"
      readOnly
      value={url}
      onFocus={(e) => e.currentTarget.select()}
      className={cn("h-11 rounded-xl text-muted-foreground", className)}
    />
  );
}
