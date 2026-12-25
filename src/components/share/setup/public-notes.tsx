"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useVisits } from "@/components/visits/visits-context";
import { getPark } from "@/lib/parks";
import { visitDateLabel, type Visit } from "@/lib/visits";
import { cn } from "@/lib/utils";
import { rowClass } from "./page-switches";

/**
 * Which notes are on the shared page. For the owner's eyes: the dates are as exact as they recorded them.
 * Notes are chosen where they are read, in the park window, so there is no switch here for all of them.
 */
export function PublicNotes({ parks }: { parks: readonly string[] }) {
  const { state, visitsFor, reload } = useVisits();
  const notes = useMemo(
    () =>
      parks
        .map((slug) => ({ slug, name: getPark(slug)?.name ?? slug }))
        .sort((a, b) => a.name.localeCompare(b.name, "en"))
        .flatMap(({ slug, name }) =>
          visitsFor(slug)
            .filter((v) => v.public && v.note !== "")
            .map((visit: Visit) => ({ id: visit.id, slug, label: `${name}, ${visitDateLabel(visit)}` })),
        ),
    [parks, visitsFor],
  );

  if (state !== "ready") {
    return (
      <div className={cn(rowClass, "text-[15px] text-muted-foreground")}>
        <p>{state === "failed" ? "Couldn’t load your notes" : "Loading your notes…"}</p>
        {state === "failed" && (
          <Button type="button" variant="ghost" onClick={() => void reload()} className="h-11 rounded-full px-3 font-semibold text-primary">
            Try again
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="px-3.5 py-2">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3">
        <div className="flex flex-col py-1 text-[15px]">
          <p>{notes.length === 0 ? "No public notes" : `${notes.length} public ${notes.length === 1 ? "note" : "notes"}`}</p>
          <p className="text-sm text-muted-foreground">Choose these one by one in your collection</p>
        </div>
        {notes.length === 0 && (
          <Link href="/collection" className={cn(buttonVariants({ variant: "ghost" }), "-mr-3 h-11 rounded-full px-3 font-semibold text-primary")}>
            Go to your collection
          </Link>
        )}
      </div>
      {notes.length > 0 && (
        <ul aria-label="Public notes" className="max-h-[220px] overflow-y-auto overscroll-contain">
          {notes.map(({ id, slug, label }) => (
            <li key={id}>
              <Link
                href={`/collection?park=${slug}`}
                className="flex min-h-11 items-center rounded-lg text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
