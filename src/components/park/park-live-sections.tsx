import Image from "next/image";
import type { Park } from "@/data/parks";
import type { NpsAlert, NpsParkDetails } from "@/lib/nps/types";
import { cn } from "@/lib/utils";
import { parkFullName } from "@/lib/parks";
import { loadParkAlerts, loadParkDetails } from "./nps-loaders";
import { isNpsLink, isNpsUrl } from "./park-links";

const UNAVAILABLE = "Live park info is unavailable right now. Your collection is unaffected.";
const WARNING_CATEGORIES = new Set(["Park Closure", "Danger"]);
const MAX_IMAGES = 3;
const MAX_ACTIVITIES = 8;

const h2Class = "font-display text-xl font-semibold md:text-[26px] md:tracking-[0.02em]";
const labelClass = "text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase";
const linkClass =
  "self-start rounded-sm text-sm font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50";

/** Paragraphs from NPS plain text (blank lines or single newlines). */
function paragraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Live NPS info: alerts, About + photos, and the visit sidebar. Details and alerts fail
 * independently; without details a quiet note stands in for About and the sidebar.
 */
export async function ParkLiveSections({ park }: { park: Park }) {
  const [details, alerts] = await Promise.all([
    loadParkDetails(park.npsParkCode),
    loadParkAlerts(park.npsParkCode),
  ]);

  return (
    <div className="flex flex-col gap-[22px] md:gap-8">
      {alerts && alerts.length > 0 && <Alerts alerts={alerts} />}
      {details ? <Details details={details} parkName={parkFullName(park)} /> : <Unavailable />}
    </div>
  );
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

function Details({ details, parkName }: { details: NpsParkDetails; parkName: string }) {
  const about = paragraphs(details.description);
  const images = details.images.filter((img) => isNpsUrl(img.url)).slice(0, MAX_IMAGES);
  const hours = details.operatingHours.find((h) => h.description.trim())?.description.trim();
  const fee = details.entranceFees.find((f) => f.cost.trim() || f.title.trim());
  const activities = details.activities.slice(0, MAX_ACTIVITIES);
  const showAbout = about.length > 0 || images.length > 0;
  const showVisit = Boolean(hours || fee || activities.length > 0);

  // Present but empty: say so, the same as when there are no details at all.
  if (!showAbout && !showVisit) return <Unavailable />;

  return (
    <div className="flex flex-col gap-[22px] md:flex-row md:flex-wrap md:gap-6">
      {showAbout && (
        <section aria-labelledby="park-about" className="flex min-w-0 flex-col gap-2.5 md:flex-[2_1_420px] md:gap-3.5">
          <h2 id="park-about" className={h2Class}>
            About
          </h2>
          {about.map((p, i) => (
            <p key={i} className="max-w-[68ch] text-[15px] leading-[1.6] text-(--park-body) md:text-base md:leading-[1.65]">
              {p}
            </p>
          ))}
          {images.length > 0 && (
            <ul className="mt-1 grid grid-cols-3 gap-2 md:gap-3">
              {images.map((img, i) => (
                <li key={`${img.url}-${i}`}>
                  <figure className="flex min-w-0 flex-col gap-1.5">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-muted">
                      <Image
                        src={img.url}
                        alt={img.altText || img.title || parkName}
                        fill
                        sizes="(min-width: 1120px) 230px, (min-width: 768px) 22vw, 33vw"
                        className="object-cover"
                      />
                    </div>
                    {img.credit && (
                      <figcaption className="truncate text-xs text-muted-foreground" title={img.credit}>
                        {img.credit}
                      </figcaption>
                    )}
                  </figure>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {showVisit && (
        <aside
          aria-labelledby="park-visit"
          className="flex flex-col gap-3.5 rounded-2xl border border-border bg-(--park-surface) p-5 md:flex-[1_1_260px] md:self-start"
        >
          <h2 id="park-visit" className="sr-only">
            Visiting
          </h2>
          {hours && (
            <div className="flex flex-col gap-1">
              <h3 className={labelClass}>Hours</h3>
              <p className="text-[15px] leading-normal whitespace-pre-line">{hours}</p>
            </div>
          )}
          {fee && (
            <div className="flex flex-col gap-1">
              <h3 className={labelClass}>Entrance fee</h3>
              <p className="text-[15px] leading-normal">
                {[fee.cost.trim() && `$${fee.cost.trim()}`, fee.title.trim()].filter(Boolean).join(" · ")}
              </p>
            </div>
          )}
          {activities.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className={labelClass}>Activities</h3>
              <ul className="flex flex-wrap gap-1.5">
                {activities.map((a) => (
                  <li key={a} className="rounded-full bg-(--park-chip) px-2.5 py-1.5 text-[13px] leading-none">
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

/** Suspense fallback shaped like the live sections, so nothing jumps when they arrive. */
export function ParkLiveSkeleton() {
  const bar = "rounded-md bg-muted motion-safe:animate-pulse";
  return (
    <div role="status" className="flex flex-col gap-[22px] md:flex-row md:flex-wrap md:gap-6">
      <span className="sr-only">Loading live park info</span>
      <div aria-hidden className="flex flex-col gap-3.5 md:flex-[2_1_420px]">
        <div className={cn(bar, "h-7 w-28")} />
        <div className="flex flex-col gap-2.5">
          <div className={cn(bar, "h-4 w-full")} />
          <div className={cn(bar, "h-4 w-[94%]")} />
          <div className={cn(bar, "h-4 w-[70%]")} />
        </div>
        <div className="mt-1 grid grid-cols-3 gap-2 md:gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn(bar, "aspect-[4/3] rounded-xl")} />
          ))}
        </div>
      </div>
      <div
        aria-hidden
        className="flex flex-col gap-4 rounded-2xl border border-border bg-(--park-surface) p-5 md:flex-[1_1_260px] md:self-start"
      >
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
  );
}
