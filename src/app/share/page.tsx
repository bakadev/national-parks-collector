import type { Metadata } from "next";
import Link from "next/link";
import { PatchGrid } from "@/components/collection/patch-grid";
import { MapLegend } from "@/components/map/map-legend";
import { USMap } from "@/components/map/us-map";
import { SharedCollectionProvider } from "@/components/share/shared-collection-provider";
import { SharedMilestones } from "@/components/share/shared-milestones";
import { PARKS } from "@/data/parks";
import { statesWithParks } from "@/lib/parks";
import { cleanShareName, decodeShare, shareTitle, sharedCollection } from "@/lib/share";
import { completedStates } from "@/lib/states";

type Search = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** The collection a share link describes, or null when the link is broken or empty. */
function readShare(search: Search) {
  const slugs = decodeShare(first(search.c));
  if (!slugs || slugs.length === 0) return null;
  const name = cleanShareName(first(search.n));
  const states = completedStates(new Set(slugs)).length;
  const summary = `${slugs.length} of ${PARKS.length} national parks collected · ${states} of ${statesWithParks().length} states complete`;
  return { slugs, name, title: shareTitle(name), states, summary };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const share = readShare(await searchParams);
  if (!share) return { title: "Shared collection" };
  return {
    title: share.title,
    description: share.summary,
    openGraph: { title: share.title, description: share.summary, type: "website" },
    twitter: { card: "summary", title: share.title, description: share.summary },
  };
}

const linkClass =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-white outline-none hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 dark:text-primary-foreground";

export default async function SharePage({ searchParams }: { searchParams: Promise<Search> }) {
  const share = readShare(await searchParams);

  if (!share) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">This link doesn’t work</h1>
        <p className="text-[15px] text-muted-foreground">
          It may have been cut short when it was copied. Ask for the link again, or start a collection of your own.
        </p>
        <Link href="/" className={linkClass}>
          Go to the map
        </Link>
      </div>
    );
  }

  const { slugs, title, states } = share;
  const percent = Math.round((slugs.length / PARKS.length) * 100);

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-[22px] px-4 pt-[18px] pb-6 md:gap-10 md:px-6 md:pt-8 md:pb-16">
      <section className="flex flex-col gap-3 md:gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-semibold tracking-[0.12em] text-accent-text uppercase">Shared collection</p>
          <h1 className="font-display text-[30px] leading-[1.05] font-semibold break-words md:text-5xl">{title}</h1>
        </div>
        <p className="text-[15px] font-medium tabular-nums md:text-lg">
          {slugs.length} of {PARKS.length} parks
          <span className="text-muted-foreground">
            {" "}
            · {states} of {statesWithParks().length} states complete
          </span>
        </p>
        <div
          role="progressbar"
          aria-label="Parks collected"
          aria-valuemin={0}
          aria-valuemax={PARKS.length}
          aria-valuenow={slugs.length}
          className="h-2.5 w-full max-w-[560px] overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-sunset" style={{ width: `${Math.max(percent, 2)}%` }} />
        </div>
      </section>

      <SharedCollectionProvider slugs={slugs}>
        <section aria-label="Map" className="flex flex-col gap-3.5">
          <MapLegend className="max-md:hidden md:self-end" />
          <USMap />
          <MapLegend className="md:hidden" />
        </section>

        <SharedMilestones data={sharedCollection(slugs)} />

        <section aria-labelledby="shared-patches-title" className="flex flex-col gap-3 md:gap-[18px]">
          <h2 id="shared-patches-title" className="font-display text-xl font-semibold md:text-[26px] md:tracking-[0.02em]">
            Patches
          </h2>
          <PatchGrid group="region" show="collected" />
        </section>
      </SharedCollectionProvider>

      <section className="flex flex-col items-center gap-3 rounded-[18px] border border-border bg-card px-6 py-8 text-center">
        <h2 className="font-display text-xl font-semibold md:text-[26px]">Start your own collection</h2>
        <p className="max-w-[46ch] text-[15px] text-muted-foreground">
          Mark off the 63 U.S. National Parks as you visit them and earn a patch for each one.
        </p>
        <Link href="/" className={linkClass}>
          Open the map
        </Link>
      </section>
    </div>
  );
}
