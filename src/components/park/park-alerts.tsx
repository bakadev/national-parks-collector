"use client";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { NpsAlert } from "@/lib/nps/types";
import { cn } from "@/lib/utils";
import { isNpsLink } from "./park-links";
import { h2Class, labelClass, linkClass } from "./sections/shared";

export const WARNING_CATEGORIES = new Set(["Park Closure", "Danger"]);

const isWarning = (alert: NpsAlert) => WARNING_CATEGORIES.has(alert.category);

/**
 * NPS alerts as a collapsed list: one row per alert (icon, title, chevron), closures and danger
 * first. Each row opens on its own to show the description and the "More info ↗" link.
 */
export function ParkAlerts({ alerts }: { alerts: NpsAlert[] }) {
  if (alerts.length === 0) return null;
  // Array.prototype.sort is stable, so each group keeps NPS's order.
  const sorted = alerts.map((alert, i) => ({ alert, key: `${alert.id}-${i}` }));
  sorted.sort((a, b) => Number(isWarning(b.alert)) - Number(isWarning(a.alert)));

  return (
    <section aria-labelledby="park-alerts" className="flex flex-col gap-2.5 md:gap-3.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="park-alerts" className={h2Class}>
          Current alerts ({alerts.length})
        </h2>
        <span className={cn(labelClass, "max-md:hidden")}>Live from NPS</span>
      </div>
      <Accordion multiple className="gap-2">
        {sorted.map(({ alert, key }) => (
          <AlertRow key={key} value={key} alert={alert} />
        ))}
      </Accordion>
    </section>
  );
}

function AlertRow({ alert, value }: { alert: NpsAlert; value: string }) {
  const warn = isWarning(alert);
  const more = isNpsLink(alert.url);
  return (
    <AccordionItem
      value={value}
      className={cn(
        "rounded-[14px] border",
        warn ? "border-(--park-alert-warn-border) bg-(--park-alert-warn)" : "border-border bg-(--park-surface)",
      )}
    >
      <AccordionTrigger className="items-center gap-3 rounded-[13px] px-3.5 py-3.5 text-sm font-semibold hover:no-underline md:gap-3.5 md:px-[18px] md:py-[13px] md:text-[15px] **:data-[slot=accordion-trigger-icon]:size-[18px]">
        <AlertIcon warn={warn} />
        <span className="min-w-0 flex-1 break-words">{alert.title}</span>
      </AccordionTrigger>
      {(alert.description || more) && (
        <AccordionContent className="flex flex-col gap-1.5 pr-3.5 pb-3.5 pl-[46px] md:pr-[18px] md:pb-4 md:pl-[54px] [&_a]:no-underline">
          {alert.description && (
            <p className="max-w-[72ch] text-[13px] leading-normal break-words whitespace-pre-line text-muted-foreground md:text-sm">
              {alert.description}
            </p>
          )}
          {more && (
            <a href={alert.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
              More info ↗
            </a>
          )}
        </AccordionContent>
      )}
    </AccordionItem>
  );
}

function AlertIcon({ warn }: { warn: boolean }) {
  return (
    <svg
      role="img"
      aria-label={warn ? "Warning" : "Information"}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-5 shrink-0 md:size-[22px]", warn ? "text-accent-text" : "text-primary")}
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
  );
}
