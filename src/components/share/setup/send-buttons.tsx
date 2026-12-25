"use client";

import { Check, Copy, Eye, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const buttonClass =
  "h-[46px] flex-auto rounded-full px-3 text-[15px] font-semibold max-[359px]:[&_svg]:hidden md:flex-1 md:px-4";

/** Copy, Preview, and Share where the device has a share menu. */
export function SendButtons({
  copied,
  onCopy,
  onPreview,
  onShare,
}: {
  copied: boolean;
  onCopy(): void;
  onPreview(): void;
  onShare(): void;
}) {
  // Rendered only in the browser, once the collection is known.
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  return (
    <div className="flex gap-2 md:gap-2.5">
      <Button type="button" variant={canShare ? "outline" : "default"} onClick={onCopy} className={buttonClass}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
      </Button>
      <Button type="button" variant="outline" onClick={onPreview} className={buttonClass}>
        <Eye aria-hidden />
        Preview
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
