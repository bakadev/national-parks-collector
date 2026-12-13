"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type KeyboardEvent } from "react";
import { Dialog, DialogClose, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import type { NpsParkDetails } from "@/lib/nps/types";
import { cn } from "@/lib/utils";

export type ParkImage = NpsParkDetails["images"][number];

const MAX_THUMBNAILS = 3;

/**
 * About's photo row: the first 3 images as buttons, each opening the viewer at its photo.
 * The viewer browses every image it is given (already filtered to nps.gov).
 */
export function AboutPhotos({ images, parkName }: { images: ParkImage[]; parkName: string }) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(0);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  if (images.length === 0) return null;

  return (
    <>
      <ul className="mt-1 grid grid-cols-3 gap-2 md:gap-4">
        {images.slice(0, MAX_THUMBNAILS).map((img, i) => {
          const caption = img.caption.trim();
          const showCaption = caption !== "" && caption !== img.title.trim();
          return (
            <li key={`${img.url}-${i}`} className="min-w-0">
              <figure className="flex min-w-0 flex-col gap-1.5">
                <button
                  type="button"
                  ref={(el) => {
                    thumbs.current[i] = el;
                  }}
                  aria-label={`Open photo: ${img.title || img.altText || parkName}`}
                  onClick={() => {
                    setStart(i);
                    setOpen(true);
                  }}
                  className="relative aspect-[4/3] cursor-zoom-in overflow-hidden rounded-xl bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:rounded-[14px]"
                >
                  <Image
                    src={img.url}
                    alt={img.altText || img.title || parkName}
                    fill
                    sizes="(min-width: 1120px) 360px, 33vw"
                    className="object-cover transition-transform duration-300 motion-safe:hover:scale-[1.03]"
                  />
                </button>
                {(showCaption || img.credit) && (
                  <figcaption className="flex min-w-0 flex-col gap-0.5">
                    {showCaption && (
                      <span className="line-clamp-3 text-xs leading-snug text-(--park-body) md:text-[13px]" title={caption}>
                        {caption}
                      </span>
                    )}
                    {img.credit && (
                      <span className="truncate text-xs text-muted-foreground" title={img.credit}>
                        {img.credit}
                      </span>
                    )}
                  </figcaption>
                )}
              </figure>
            </li>
          );
        })}
      </ul>
      <PhotoViewer
        images={images}
        startIndex={start}
        open={open}
        onOpenChange={setOpen}
        parkName={parkName}
        finalFocus={() => thumbs.current[start] ?? true}
      />
    </>
  );
}

/**
 * A full-screen dark photo viewer: the image fitted in the middle, Close and a "2 / 12" counter on
 * top, round ‹ › buttons at the sides (wrapping around), the caption and credit below.
 * Arrow keys step through the photos; Esc closes. Only the current image is loaded.
 */
export function PhotoViewer({
  images,
  startIndex,
  open,
  onOpenChange,
  parkName,
  finalFocus,
}: {
  images: ParkImage[];
  startIndex: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parkName: string;
  finalFocus?: DialogPrimitive.Popup.Props["finalFocus"];
}) {
  const [index, setIndex] = useState(startIndex);
  const [wasOpen, setWasOpen] = useState(open);
  // Opening starts at the photo that was clicked.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setIndex(startIndex);
  }

  const n = images.length;
  if (n === 0) return null;
  const current = Math.min(index, n - 1);
  const img = images[current];
  const step = (by: number) => setIndex((current + by + n) % n);
  const caption = img.caption.trim() || img.title.trim();

  function onKeyDown(e: KeyboardEvent) {
    if (n < 2) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    }
  }

  const arrow =
    "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-black/40 text-white outline-none backdrop-blur-sm transition-colors hover:bg-white/15 focus-visible:ring-3 focus-visible:ring-white/60 md:size-12";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Popup
          finalFocus={finalFocus}
          onKeyDown={onKeyDown}
          className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
        >
          <DialogTitle className="sr-only">{`${parkName} photos`}</DialogTitle>
          <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center px-3 py-3 md:px-6 md:py-4">
            <DialogClose
              aria-label="Close photos"
              className="flex items-center gap-1.5 justify-self-start rounded-full px-3 py-2 text-sm font-semibold text-white outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-white/60"
            >
              Close
              <X aria-hidden className="size-4" />
            </DialogClose>
            <p aria-live="polite" className="text-sm font-semibold tabular-nums">
              {`${current + 1} / ${n}`}
            </p>
          </div>
          <div className="relative min-h-0 flex-1 md:px-24">
            <div className="relative size-full">
              <Image
                key={img.url}
                src={img.url}
                alt={img.altText || img.title || parkName}
                fill
                sizes="100vw"
                className="object-contain"
              />
            </div>
            {n > 1 && (
              <>
                <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className={cn(arrow, "left-3 md:left-6")}>
                  <ChevronLeft aria-hidden className="size-5 md:size-6" />
                </button>
                <button type="button" aria-label="Next photo" onClick={() => step(1)} className={cn(arrow, "right-3 md:right-6")}>
                  <ChevronRight aria-hidden className="size-5 md:size-6" />
                </button>
              </>
            )}
          </div>
          <div className="mx-auto flex w-full max-w-[72ch] shrink-0 flex-col items-center gap-1 px-5 pt-4 pb-6 text-center md:pb-8">
            {caption && <p className="text-sm leading-snug text-white/90 md:text-[15px]">{caption}</p>}
            {img.credit && <p className="text-xs text-white/60 md:text-[13px]">{img.credit}</p>}
          </div>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
