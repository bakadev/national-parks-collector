"use client";

import { PARKS } from "@/data/parks";
import { useCollection } from "@/lib/collection/context";
import { getPark } from "@/lib/parks";

/** "{n} of 63 patches". The server (and first client) render shows 0 until the stored collection loads. */
export function CollectionHeading() {
  const { collected } = useCollection();
  const count = [...collected].filter((slug) => getPark(slug)).length;

  return (
    <section className="flex flex-col gap-1.5">
      <p className="text-[13px] font-semibold tracking-[0.12em] text-accent-text uppercase max-md:hidden">Collection</p>
      <h1 className="font-display text-[30px] leading-[1.05] font-semibold tabular-nums md:text-5xl">
        {count} of {PARKS.length} patches
      </h1>
    </section>
  );
}
