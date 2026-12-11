"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { NextMilestone } from "@/components/home/next-milestone";
import { SignUpStrip } from "@/components/nudge/sign-up-strip";
import { PARKS } from "@/data/parks";
import { useCollection } from "@/lib/collection/context";
import { statesWithParks } from "@/lib/parks";
import { completedStates } from "@/lib/states";
import { cn } from "@/lib/utils";

const TOTAL_PARKS = PARKS.length;
const TOTAL_STATES = statesWithParks().length;

type StatProps = {
  value: number;
  of: number;
  /** Phone tile label (shown above, uppercase). */
  short: string;
  /** Desktop label (shown below the number). */
  long: string;
  big?: boolean;
};

/** A count over its total: a white tile on phones, bare type over the art on desktop. */
function Stat({ value, of, short, long, big }: StatProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-0.5 rounded-[14px] border border-border bg-white px-3.5 py-3 dark:bg-card",
        "md:rounded-none md:border-0 md:bg-transparent md:p-0 md:dark:bg-transparent",
        !big && "md:pb-1",
      )}
    >
      <p
        className={cn(
          "font-display text-[30px] leading-[1.1] font-semibold tabular-nums md:leading-none",
          big ? "md:text-[72px]" : "md:text-[36px]",
        )}
      >
        <span>{value}</span>
        <span className={cn("text-base text-muted-foreground", big ? "md:text-[30px]" : "md:text-xl")}>
          {` / ${of}`}
        </span>
      </p>
      <p className="order-first text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase md:order-none md:text-[15px] md:font-normal md:tracking-normal md:normal-case">
        <span className="md:hidden">{short}</span>
        <span className="max-md:hidden">{long}</span>
      </p>
    </div>
  );
}

/**
 * The home hero: your progress over the panoramic art. On desktop the stats sit on a cream
 * (dark: forest) wash over the art's calm left side; on phones the art is a banner above
 * two stat tiles.
 */
export function HomeHero() {
  const { collected, hydrated } = useCollection();
  const count = collected.size;
  const states = useMemo(() => completedStates(collected).length, [collected]);
  const pct = (count / TOTAL_PARKS) * 100;

  // Animate the bar only for changes after load, never for the jump from the stored collection.
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    if (!hydrated) return;
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, [hydrated]);

  return (
    <section
      aria-labelledby="home-title"
      className="relative flex flex-col gap-3.5 md:isolate md:min-h-[330px] md:overflow-hidden md:rounded-[22px]"
    >
      <div
        aria-hidden
        className="relative h-[136px] overflow-hidden rounded-[18px] md:absolute md:inset-0 md:-z-10 md:h-auto md:rounded-none"
      >
        <Image
          src="/art/home-header.webp"
          alt=""
          fill
          preload
          // Rendered width = the page container: viewport minus its gutters (16px phones, 24px md),
          // capped at 1320 - 48. The phone banner is width-bound too (art is 2.36:1, banner 2.87:1+).
          sizes="(min-width: 1368px) 1272px, (min-width: 768px) calc(100vw - 48px), calc(100vw - 32px)"
          className="object-cover object-[60%_center] md:object-center dark:brightness-[0.82] dark:saturate-[0.9]"
        />
        <div className="absolute inset-0 hidden bg-[linear-gradient(90deg,rgba(245,242,236,0.95)_0%,rgba(245,242,236,0.88)_34%,rgba(245,242,236,0)_58%)] md:block dark:bg-[linear-gradient(90deg,rgba(20,32,28,0.95)_0%,rgba(20,32,28,0.86)_34%,rgba(20,32,28,0)_58%)]" />
      </div>

      <div className="flex flex-col gap-3.5 md:max-w-[420px] md:gap-[18px] md:px-9 md:py-8">
        <h1
          id="home-title"
          className="text-[13px] font-semibold tracking-[0.12em] text-accent-text uppercase max-md:sr-only"
        >
          Your collection
        </h1>
        {/* Nudge A: below the art, above the stats (guests only). */}
        <SignUpStrip />
        <div className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:items-end md:gap-7">
          <Stat value={count} of={TOTAL_PARKS} short="Parks" long="parks collected" big />
          <Stat value={states} of={TOTAL_STATES} short="States completed" long="states completed" />
        </div>
        <div
          role="progressbar"
          aria-label="Parks collected"
          aria-valuemin={0}
          aria-valuemax={TOTAL_PARKS}
          aria-valuenow={count}
          aria-valuetext={`${count} of ${TOTAL_PARKS} parks`}
          className="h-2.5 overflow-hidden rounded-full bg-[#e4ddcf] dark:bg-white/12"
        >
          <div
            className={cn(
              "h-full rounded-full bg-sunset",
              animate && "transition-[width] duration-700 ease-out motion-reduce:transition-none",
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
        <NextMilestone />
      </div>
    </section>
  );
}
