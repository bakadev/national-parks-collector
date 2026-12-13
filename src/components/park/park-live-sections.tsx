import type { Park } from "@/data/parks";
import type { NpsParkDetails, NpsVideo } from "@/lib/nps/types";
import { cn } from "@/lib/utils";
import { parkFullName } from "@/lib/parks";
import { loadParkAlerts, loadParkDetails, loadParkVideos } from "./nps-loaders";
import { ParkAlerts } from "./park-alerts";
import { photosHref } from "./park-links";
import { ParkJumpBar, type JumpSection } from "./park-jump-bar";
import { ParkVideos } from "./park-videos";
import { AboutSection, aboutContent, type AboutContent } from "./sections/about-section";
import { PlanYourVisitSection, visitContent, type VisitContent } from "./sections/plan-your-visit-section";
import { paragraphs } from "./sections/shared";
import { WhenToGoSection } from "./sections/when-to-go-section";

const UNAVAILABLE = "Live park info is unavailable right now. Your collection is unaffected.";

/**
 * Live NPS info: the jump bar, alerts, About + photos, Videos, then When to go beside Plan your visit.
 * Details, alerts and videos fail independently; without details a quiet note stands in for the rest,
 * and there is no jump bar.
 */
export async function ParkLiveSections({ park }: { park: Park }) {
  const [details, alerts, videos] = await Promise.all([
    loadParkDetails(park.npsParkCode),
    loadParkAlerts(park.npsParkCode),
    loadParkVideos(park.npsParkCode),
  ]);

  const content = details ? detailsContent(details, videos ?? []) : null;

  return (
    <div className="flex flex-col gap-[22px] md:gap-8">
      {content && <ParkJumpBar sections={jumpSections(content)} />}
      {alerts && <ParkAlerts alerts={alerts} />}
      {content ? <Details content={content} park={park} /> : <Unavailable />}
    </div>
  );
}

type DetailsContent = {
  about: AboutContent | null;
  videos: NpsVideo[];
  when: string[];
  visit: VisitContent | null;
};

/** What each section would show, or null when none has anything (the unavailable note stands in). */
function detailsContent(details: NpsParkDetails, videos: NpsVideo[]): DetailsContent | null {
  const about = aboutContent(details);
  const when = paragraphs(details.weatherInfo);
  const visit = visitContent(details, new Date().toISOString().slice(0, 10));
  // Present but empty: say so, the same as when there are no details at all.
  if (!about && when.length === 0 && !visit) return null;
  return { about, videos, when, visit };
}

/** The jump bar's links: exactly the sections Details renders, in page order. */
function jumpSections({ about, videos, when, visit }: DetailsContent): JumpSection[] {
  return [
    about && { id: "park-about", label: "About" },
    videos.length > 0 && { id: "park-videos", label: "Videos" },
    when.length > 0 && { id: "park-when", label: "When to go" },
    visit && { id: "park-visit", label: "Plan your visit" },
  ].filter((s): s is JumpSection => Boolean(s));
}

function Unavailable() {
  return (
    <p
      role="status"
      className="rounded-[14px] border border-dashed border-(--park-note-border) bg-(--park-surface) px-5 py-[18px] text-[15px] text-muted-foreground"
    >
      {UNAVAILABLE}
    </p>
  );
}

function Details({ content, park }: { content: DetailsContent; park: Park }) {
  const { about, videos, when, visit } = content;
  return (
    <>
      {about && <AboutSection content={about} parkName={parkFullName(park)} moreHref={photosHref(park)} />}
      <ParkVideos videos={videos} moreHref={photosHref(park)} parkName={parkFullName(park)} parkSlug={park.slug} />
      {(when.length > 0 || visit) && (
        <div className="flex flex-col gap-[22px] md:flex-row md:items-start md:gap-6">
          {when.length > 0 && <WhenToGoSection text={when} />}
          {visit && <PlanYourVisitSection content={visit} />}
        </div>
      )}
    </>
  );
}

/** Suspense fallback shaped like the live sections, so nothing jumps when they arrive. */
export function ParkLiveSkeleton() {
  const bar = "rounded-md bg-muted motion-safe:animate-pulse";
  const heading = cn(bar, "h-7 md:h-8");
  return (
    <div role="status" className="flex flex-col gap-[22px] md:gap-8">
      <span className="sr-only">Loading live park info</span>
      <div aria-hidden className="flex flex-col gap-2.5 md:gap-3.5">
        <div className={cn(heading, "w-28")} />
        <div className="flex max-w-[68ch] flex-col gap-2.5">
          <div className={cn(bar, "h-4 w-full")} />
          <div className={cn(bar, "h-4 w-[94%]")} />
          <div className={cn(bar, "h-4 w-[70%]")} />
        </div>
        <div className="mt-1 grid grid-cols-3 gap-2 md:gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn(bar, "aspect-[4/3] rounded-xl md:rounded-[14px]")} />
          ))}
        </div>
        <div className={cn(bar, "h-4 w-52")} />
      </div>
      <div aria-hidden className="flex flex-col gap-[22px] md:flex-row md:items-start md:gap-6">
        <div className="flex min-w-0 flex-col gap-2.5 md:flex-[2_1_420px] md:gap-3.5">
          <div className={cn(heading, "w-36")} />
          <div className="flex max-w-[68ch] flex-col gap-2.5">
            <div className={cn(bar, "h-4 w-full")} />
            <div className={cn(bar, "h-4 w-[88%]")} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2.5 md:max-w-[420px] md:flex-[1_1_300px] md:gap-3.5">
          <div className={cn(heading, "w-44")} />
          <div className="flex flex-col gap-4 rounded-2xl border border-border bg-(--park-surface) p-5">
            {[0, 1].map((i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className={cn(bar, "h-3 w-20")} />
                <div className={cn(bar, "h-4 w-[80%]")} />
              </div>
            ))}
            <div className="flex flex-wrap gap-1.5">
              {[64, 88, 72, 56].map((w) => (
                <div key={w} className={cn(bar, "h-[26px] rounded-full")} style={{ width: w }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
