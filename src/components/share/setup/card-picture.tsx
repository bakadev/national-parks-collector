"use client";

import { Button } from "@/components/ui/button";
import { CARD_SIZES, type CardSize } from "@/lib/share-card";
import { cn } from "@/lib/utils";
import type { useCardPicture } from "./use-card-picture";

/** A picture as it will be sent, at its real shape while it loads. */
export function CardPicture({
  picture,
  size,
  alt,
  className,
}: {
  picture: ReturnType<typeof useCardPicture>;
  size: CardSize;
  /** Empty inside a control that is already named. */
  alt: string;
  className?: string;
}) {
  const { width, height } = CARD_SIZES[size];
  const { src, loading, failed, retry } = picture;
  return (
    <div
      className={cn("relative w-full overflow-hidden bg-border/60", className)}
      style={{ aspectRatio: `${width} / ${height}` }}
      aria-busy={loading || undefined}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- drawn by our server and already its final size
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          className={cn("absolute inset-0 size-full object-contain transition-opacity", loading && "opacity-50")}
        />
      )}
      {!src && loading && <div aria-hidden className="absolute inset-0 animate-pulse bg-muted motion-reduce:animate-none" />}
      {failed && alt !== "" && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
          <p className="text-sm font-semibold">Couldn’t draw this picture.</p>
          <Button type="button" variant="outline" onClick={retry} className="h-11 rounded-full px-4 font-semibold">
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
