import Link from "next/link";
import type { ReactNode } from "react";
import { Patch } from "@/components/patch";
import type { Park } from "@/data/parks";
import { getPark } from "@/lib/parks";

/** The strips and their empty boxes share a height, so nothing jumps when the stored collection loads. */
const HEIGHT = "min-h-[172px]";

const LIMIT = 8;

/** The newest parks of a slug → date list. Unparsable dates count as the oldest; equal dates fall back to slug order. */
export function newestParks(entries: [slug: string, date: string][]): Park[] {
  return entries
    .map(([slug, date]) => {
      const at = Date.parse(date);
      return { park: getPark(slug), slug, at: Number.isNaN(at) ? -Infinity : at };
    })
    .filter((e): e is typeof e & { park: Park } => e.park !== undefined)
    .sort((a, b) => (a.at === b.at ? a.slug.localeCompare(b.slug) : a.at > b.at ? -1 : 1))
    .slice(0, LIMIT)
    .map((e) => e.park);
}

type StripSectionProps = {
  id: string;
  title: string;
  link?: { href: string; label: string };
  children: ReactNode;
};

/** A titled home page section with an optional "see all" link. */
export function StripSection({ id, title, link, children }: StripSectionProps) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className="flex flex-col gap-3.5 outline-none max-md:mt-4 md:gap-[18px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`${id}-title`} className="font-display text-[22px] font-semibold tracking-[0.02em] md:text-[26px]">
          {title}
        </h2>
        {link && (
          <Link
            href={link.href}
            className="-my-2 inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** The dashed box shown when there are no patches to list. */
export function StripBox({ children }: { children?: ReactNode }) {
  return (
    <div
      className={`flex ${HEIGHT} flex-col items-center justify-center gap-3.5 rounded-[18px] border border-dashed border-(--map-search-border) px-6 text-center text-[15px] text-muted-foreground`}
    >
      {children}
    </div>
  );
}

type PatchStripProps = { parks: Park[]; collected: boolean; labelledBy: string };

/** Patches linking to their parks, in a row that scrolls sideways on phones. */
export function PatchStrip({ parks, collected, labelledBy }: PatchStripProps) {
  return (
    <ul
      aria-labelledby={labelledBy}
      className={`-mx-4 flex ${HEIGHT} gap-[22px] overflow-x-auto px-4 pt-1 pb-2.5 md:mx-0 md:px-0.5`}
    >
      {parks.map((park) => (
        <li key={park.slug} className="flex-none">
          <Link
            href={`/parks/${park.slug}`}
            className="group flex w-[108px] flex-col items-center gap-2 rounded-xl text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {/* The name below labels the link. */}
            <span aria-hidden>
              <Patch
                slug={park.slug}
                name={park.name}
                collected={collected}
                size="md"
                className="transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none"
              />
            </span>
            <span className="text-center text-[13px] leading-snug text-muted-foreground group-hover:text-foreground">
              {park.name}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
