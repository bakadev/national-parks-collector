import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadParkDetails } from "@/components/park/nps-loaders";
import { ParkHeader } from "@/components/park/park-header";
import { npsHref } from "@/components/park/park-links";
import { parkOutline } from "@/components/park/park-outlines";
import { ParkLiveSections, ParkLiveSkeleton } from "@/components/park/park-live-sections";
import { pageColumnClass } from "@/components/park/sections/shared";
import { StickyCollectBar } from "@/components/park/sticky-collect-bar";
import { PARKS } from "@/data/parks";
import { getPark, parkFullName } from "@/lib/parks";
import { cn } from "@/lib/utils";

export const dynamicParams = false;
// CI builds without the NPS key, so every page is prerendered with the "unavailable" note and
// stays that way for one revalidate period after each deploy. Keep that window short.
// NPS calls stay bounded by the fetch-level cache (1h alerts, 24h details), and failed fetches are not cached.
export const revalidate = 300;

export function generateStaticParams() {
  return PARKS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/parks/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const park = getPark(slug);
  return park ? { title: parkFullName(park) } : {};
}

export default async function ParkPage({ params }: PageProps<"/parks/[slug]">) {
  const { slug } = await params;
  const park = getPark(slug);
  if (!park) notFound();

  // Not awaited: the header renders at once with the park-code URL, then the API's.
  const npsUrl = loadParkDetails(park.npsParkCode).then((d) => npsHref(park, d?.url));

  return (
    // Phones: extra bottom room so the sticky Collect bar (72px) never covers the last section.
    // Full width, so the live sections' jump bar can span the window; everything else sits in the page column.
    <div className="flex w-full flex-col gap-[22px] pt-2 pb-8 md:gap-8 md:pt-7 md:pb-16">
      <div data-slot="page-column" className={cn(pageColumnClass, "flex flex-col gap-[22px] md:gap-8")}>
        <Link
          href="/"
          className="-mx-2.5 inline-flex min-h-11 items-center self-start rounded-md px-2.5 text-[15px] font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50 md:-my-3.5 md:text-sm"
        >
          ← <span className="ml-1.5 md:hidden">Map</span>
          <span className="ml-1 max-md:hidden">Back to map</span>
        </Link>
        <ParkHeader park={park} npsUrl={npsUrl} outline={parkOutline(park.slug)} />
      </div>
      <Suspense fallback={<ParkLiveSkeleton />}>
        <ParkLiveSections park={park} />
      </Suspense>
      <StickyCollectBar park={park} npsUrl={npsUrl} />
    </div>
  );
}
