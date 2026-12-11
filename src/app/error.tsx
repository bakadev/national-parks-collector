"use client";

import Link from "next/link";
import { useEffect } from "react";

const button =
  "inline-flex min-h-12 items-center justify-center rounded-full px-[22px] text-base font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/** The calm fallback for an unexpected error anywhere below the root layout. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center md:py-24">
      <h1 className="font-display text-[36px] leading-[1.05] font-semibold md:text-[52px]">Something went wrong</h1>
      <p className="max-w-[46ch] text-[15px] leading-relaxed text-muted-foreground md:text-base">
        This page didn’t load properly. Your parks are safe. Try again, or head back to the map.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className={`${button} bg-primary text-primary-foreground hover:bg-primary/90`}
        >
          Try again
        </button>
        <Link href="/" className={`${button} border border-border bg-background hover:bg-muted`}>
          Back to the map
        </Link>
      </div>
    </div>
  );
}
