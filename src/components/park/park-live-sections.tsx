import type { Park } from "@/data/parks";
import type { NpsAlert, NpsParkDetails, NpsVideo } from "@/lib/nps/types";
import { cn } from "@/lib/utils";
import { parkFullName } from "@/lib/parks";
import { loadParkAlerts, loadParkDetails, loadParkVideos } from "./nps-loaders";
import { isNpsLink, photosHref } from "./park-links";
import { ParkJumpBar, type JumpSection } from "./park-jump-bar";
import { ParkVideos } from "./park-videos";
import { AboutSection, aboutContent, type AboutContent } from "./sections/about-section";
import { PlanYourVisitSection, visitContent, type VisitContent } from "./sections/plan-your-visit-section";
import { h2Class, linkClass, paragraphs } from "./sections/shared";
import { WhenToGoSection } from "./sections/when-to-go-section";

const UNAVAILABLE = "Live park info is unavailable right now. Your collection is unaffected.";
const WARNING_CATEGORIES = new Set(["Park Closure", "Danger"]);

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
      {alerts && alerts.length > 0 && <Alerts alerts={alerts} />}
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

function Alerts({ alerts }: { alerts: NpsAlert[] }) {
  return (
    <section aria-labelledby="park-alerts" className="flex flex-col gap-2.5 md:gap-3.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="park-alerts" className={h2Class}>
          Current alerts
        </h2>
        <span className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase max-md:hidden">
          Live from NPS
        </span>
      </div>
      <ul className="flex flex-col gap-2.5 md:gap-3.5">
        {alerts.map((alert, i) => (
          <AlertItem key={`${alert.id}-${i}`} alert={alert} />
        ))}
      </ul>
    </section>
  );
}

function AlertItem({ alert }: { alert: NpsAlert }) {
  const warn = WARNING_CATEGORIES.has(alert.category);
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-[14px] border p-3.5 md:gap-3.5 md:px-[18px] md:py-4",
        warn
          ? "border-(--park-alert-warn-border) bg-(--park-alert-warn)"
          : "border-border bg-(--park-surface)",
      )}
    >
      <svg
        role="img"
        aria-label={warn ? "Warning" : "Information"}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn("mt-0.5 size-5 shrink-0 md:size-[22px]", warn ? "text-accent-text" : "text-primary")}
      >
        {warn ? (
          <>
            <path d="M12 3l10 18H2z" />
            <path d="M12 10v5" />
            <path d="M12 18h.01" />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5" />
            <path d="M12 8h.01" />
          </>
        )}
      </svg>
      <div className="flex min-w-0 flex-col gap-[3px] md:gap-1">
        <p className="text-sm font-semibold md:text-[15px]">{alert.title}</p>
        {alert.description && (
          <p className="max-w-[72ch] text-[13px] leading-normal break-words whitespace-pre-line text-muted-foreground md:text-sm">
            {alert.description}
          </p>
        )}
        {isNpsLink(alert.url) && (
          <a href={alert.url} target="_blank" rel="noopener noreferrer" className={cn(linkClass, "mt-1")}>
            More info ↗
          </a>
        )}
      </div>
    </li>
  );
}

function Details({ content, park }: { content: DetailsContent; park: Park }) {
  const { about, videos, when, visit } = content;
  return (
    <>
      {about && <AboutSection content={about} parkName={parkFullName(park)} moreHref={photosHref(park)} />}
      <ParkVideos videos={videos} moreHref={photosHref(park)} parkName={parkFullName(park)} />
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
