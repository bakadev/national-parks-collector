import { useId } from "react";
import { Patch } from "@/components/patch";
import { getPark } from "@/lib/parks";
import type { SharedParkVisits } from "@/lib/shared-visits";

/** What the owner chose to show of their visits, a card for each park. Renders nothing when there is none. */
export function SharedVisits({ visits }: { visits: readonly SharedParkVisits[] }) {
  const titleId = useId();
  if (visits.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 md:gap-[18px]">
      <h2 id={titleId} className="font-display text-xl font-semibold md:text-[26px] md:tracking-[0.02em]">
        Visits
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {visits.map(({ slug, summary, notes }) => {
          const name = getPark(slug)?.name ?? slug;
          return (
            <li key={slug} className="flex min-w-0 items-start gap-3.5 rounded-2xl border border-border bg-card p-3.5">
              <span aria-hidden className="shrink-0">
                <Patch slug={slug} name={name} collected size="sm" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h3 className="font-display text-lg leading-tight font-semibold">{name}</h3>
                {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
                {notes.map((note, i) => (
                  // The list never changes while it is on screen, and an id is not something to send.
                  <figure key={i} className="mt-1.5 flex flex-col gap-1 border-l-2 border-sunset pl-3">
                    <blockquote dir="auto" className="text-[15px] leading-normal wrap-anywhere whitespace-pre-line">
                      {note.text}
                    </blockquote>
                    {note.date && <figcaption className="text-[13px] text-muted-foreground">{note.date}</figcaption>}
                  </figure>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
