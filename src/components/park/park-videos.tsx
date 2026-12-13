"use client";

import { Play } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { NpsVideo } from "@/lib/nps/types";
import { captionsHref } from "./park-links";
import { h2Class, linkClass } from "./sections/shared";

const MAX_VIDEOS = 4;

/** Milliseconds as m:ss (minutes are not wrapped into hours). */
export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Up to 4 NPS videos as poster cards. Nothing loads until play is pressed: only then does a card
 * get its <video>. Starting one pauses any other that is playing.
 */
export function ParkVideos({
  videos,
  moreHref,
  parkName,
  parkSlug,
}: {
  videos: NpsVideo[];
  moreHref: string;
  parkName: string;
  parkSlug: string;
}) {
  const [started, setStarted] = useState<ReadonlySet<string>>(new Set());
  const listRef = useRef<HTMLUListElement>(null);
  const shown = videos.slice(0, MAX_VIDEOS);
  if (shown.length === 0) return null;

  function onPlay(e: SyntheticEvent<HTMLVideoElement>) {
    listRef.current?.querySelectorAll("video").forEach((v) => {
      if (v !== e.currentTarget) v.pause();
    });
  }

  return (
    <section aria-labelledby="park-videos" className="flex min-w-0 flex-col gap-2.5 md:gap-3.5">
      <h2 id="park-videos" className={h2Class}>
        Videos
      </h2>
      <ul
        ref={listRef}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-5 md:overflow-visible md:px-0 md:pb-0"
      >
        {shown.map((video, i) => (
          <li key={`${video.src}-${i}`} className="flex w-[82%] shrink-0 snap-start flex-col gap-2 md:w-auto md:gap-2.5">
            {started.has(video.src) ? (
              <Player video={video} parkSlug={parkSlug} onPlay={onPlay} />
            ) : (
              <button
                type="button"
                aria-label={`Play ${video.title}`}
                onClick={() => setStarted((s) => new Set(s).add(video.src))}
                className="group relative aspect-video overflow-hidden rounded-[14px] bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {video.poster ? (
                  <Image src={video.poster} alt="" fill sizes="(min-width: 768px) 540px, 82vw" className="object-cover" />
                ) : (
                  <Placeholder video={video} parkName={parkName} />
                )}
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="flex h-11 w-16 items-center justify-center rounded-full bg-black/60 text-white shadow-md backdrop-blur-sm transition-colors group-hover:bg-black/75 md:h-12 md:w-[72px]">
                    <Play aria-hidden className="size-5 fill-current md:size-[22px]" />
                  </span>
                </span>
              </button>
            )}
            <div className="flex min-w-0 flex-col gap-0.5">
              <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold md:text-base">{video.title}</h3>
              <p data-slot="video-duration" className="flex items-center gap-1 text-[13px] text-muted-foreground">
                <Play aria-hidden className="size-3 fill-current" />
                <span>{formatDuration(video.durationMs)}</span>
              </p>
              {video.credit.trim() && (
                <p data-slot="video-credit" className="truncate text-xs text-muted-foreground" title={video.credit.trim()}>
                  {video.credit.trim()}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      <a href={moreHref} target="_blank" rel="noopener noreferrer" className={linkClass}>
        More videos on NPS ↗
      </a>
    </section>
  );
}

/**
 * No poster: a solid park-palette card with the park name, the title set large and a duration chip.
 * One title line on phones, so it stays clear of the centred play pill on a small card.
 */
function Placeholder({ video, parkName }: { video: NpsVideo; parkName: string }) {
  return (
    <span
      data-slot="video-placeholder"
      aria-hidden
      className="absolute inset-0 flex flex-col justify-between bg-(--park-video) p-3.5 text-left text-(--park-video-ink) md:p-5"
    >
      <span className="flex items-start justify-between gap-3">
        <span className="truncate text-[11px] font-semibold tracking-[0.08em] uppercase opacity-80 md:text-xs">
          {parkName}
        </span>
        <span className="shrink-0 rounded-full bg-(--park-video-ink)/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums md:text-xs">
          {formatDuration(video.durationMs)}
        </span>
      </span>
      <span className="line-clamp-1 max-w-[90%] font-display text-base leading-tight font-semibold md:line-clamp-2 md:max-w-[85%] md:text-[22px]">
        {video.title}
      </span>
    </span>
  );
}

function Player({
  video,
  parkSlug,
  onPlay,
}: {
  video: NpsVideo;
  parkSlug: string;
  onPlay: (e: SyntheticEvent<HTMLVideoElement>) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  // The play button is gone; keep keyboard focus on what replaced it.
  useEffect(() => ref.current?.focus(), []);
  return (
    <video
      ref={ref}
      controls
      autoPlay
      playsInline
      preload="none"
      src={video.src}
      aria-label={video.title}
      onPlay={onPlay}
      tabIndex={0}
      className="aspect-video w-full rounded-[14px] bg-black outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {video.captionsVtt && (
        <track kind="captions" srcLang="en" label="English" src={captionsHref(parkSlug, video.captionsVtt)} default />
      )}
    </video>
  );
}
