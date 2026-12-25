"use client";

import { Tabs } from "@base-ui/react/tabs";
import { Download } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import type { CardSize } from "@/lib/share-card";
import type { SharedParkVisits } from "@/lib/shared-visits";
import { SITE_URL } from "@/lib/site";
import { cn } from "@/lib/utils";
import { SharedCollectionView } from "../shared-collection-view";
import { CardPicture } from "./card-picture";
import { Segmented, segmentClass, segmentedListClass } from "./segmented";
import { useCardPicture, type PictureRequest } from "./use-card-picture";

export type SharedPage = {
  title: string;
  parks: readonly string[];
  show: { map: boolean; milestones: boolean };
  /** Exactly what friends would get. None for a guest. */
  visits: readonly SharedParkVisits[];
};

/** A page to preview, and what to say about it. */
export type PagePreviewProps = {
  page: SharedPage;
  badges: number;
  named: boolean;
  /** Why visits are missing from the preview, if they are. */
  missing?: ReactNode;
};

const HOST = new URL(SITE_URL).host;
const stageClass =
  "flex flex-col items-center gap-3 rounded-[18px] bg-muted p-3.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/** What will be sent, three ways. Guests get two, and `locked` in place of the third. */
export function PreviewPane({
  message,
  page,
  ...last
}: { message: ReactNode; page: ReactNode } & ({ image: ReactNode } | { locked: ReactNode })) {
  const locked = "locked" in last;
  return (
    <Tabs.Root defaultValue="message" className="flex flex-col gap-3.5">
      <div className={segmentedListClass}>
        <Tabs.List aria-label="Preview" activateOnFocus className={cn("flex", locked ? "flex-2" : "flex-1")}>
          <Tabs.Tab value="message" className={segmentClass}>
            In a message
          </Tabs.Tab>
          <Tabs.Tab value="page" className={segmentClass}>
            Your page
          </Tabs.Tab>
          {!locked && (
            <Tabs.Tab value="image" className={segmentClass}>
              Image
            </Tabs.Tab>
          )}
        </Tabs.List>
        {/* Beside the tabs, not one of them: it opens a sign-up offer. */}
        {locked && last.locked}
      </div>
      <Tabs.Panel value="message" className={stageClass}>
        {message}
      </Tabs.Panel>
      <Tabs.Panel value="page" className={stageClass}>
        {page}
      </Tabs.Panel>
      {!locked && (
        <Tabs.Panel value="image" className={stageClass}>
          {last.image}
        </Tabs.Panel>
      )}
    </Tabs.Root>
  );
}

/** The card as a message app shows it. */
export function MessagePreview({
  request,
  words,
  settleMs,
}: {
  request: PictureRequest;
  words: { title: string; description: string };
  settleMs?: number;
}) {
  const picture = useCardPicture(request, settleMs);
  return (
    <div className="w-full max-w-[440px] overflow-hidden rounded-[18px] bg-card shadow-sm">
      <CardPicture picture={picture} size="card" alt={`${words.title}. ${words.description}`} />
      <div className="px-3.5 pt-2.5 pb-3">
        <p className="text-[15px] font-semibold break-words">{words.title}</p>
        <p className="text-sm text-muted-foreground">
          {words.description} · {HOST}
        </p>
      </div>
    </div>
  );
}

const PAGE_WIDTH = 1040;

const joined = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const counted = (n: number, thing: string, things: string) => `${n} ${n === 1 ? thing : things}`;

/** What the shared page holds, in words. */
export function friendsSee(page: SharedPage, badges: number, named: boolean): string {
  const dated = page.visits.filter((v) => v.summary !== null).length;
  const notes = page.visits.reduce((sum, v) => sum + v.notes.length, 0);
  const mine = [named && "name", page.show.map && "map"].filter((x) => x !== false);
  const things = [
    ...mine.map((x, i) => (i === 0 ? `your ${x}` : x)),
    ...(page.show.milestones && badges > 0 ? [counted(badges, "milestone", "milestones")] : []),
    counted(page.parks.length, "patch", "patches"),
    ...(dated > 0 ? [`visits to ${counted(dated, "park", "parks")}`] : []),
    ...(notes > 0 ? [counted(notes, "public note", "public notes")] : []),
  ];
  return `Friends see ${joined(things)}.`;
}

/** Said beside a preview while the visits aren't here, so that it doesn't pass for the whole page. */
export function VisitsMissing({ failed, onRetry }: { failed: boolean; onRetry(): void }) {
  if (!failed) return <p className="self-start text-sm text-muted-foreground">Loading your visits…</p>;
  return (
    <div className="flex w-full items-center justify-between gap-3 text-sm">
      <p className="text-destructive">Couldn’t load your visits, so they’re missing from this preview.</p>
      <Button type="button" variant="outline" onClick={onRetry} className="h-11 rounded-full px-4 font-semibold">
        Try again
      </Button>
    </div>
  );
}

/** The real shared page, view-only, in a scrolling box. Desktop draws it at a desktop width, scaled to fit. */
export function PagePreview({ page, badges, named, missing }: PagePreviewProps) {
  const isDesktop = useIsDesktop();
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => el.clientWidth > 0 && setZoom(el.clientWidth / PAGE_WIDTH));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {/* The preview itself is inert, which hides it from screen readers, so this says what it holds. */}
      <p className="self-start text-sm">{friendsSee(page, badges, named)}</p>
      {missing}
      <div
        ref={box}
        role="region"
        aria-label="Preview of your shared page"
        tabIndex={0}
        className="h-[min(440px,50vh)] min-h-[280px] w-full overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl bg-background shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div inert style={isDesktop ? { width: PAGE_WIDTH, zoom } : undefined}>
          <SharedCollectionView {...page} />
        </div>
      </div>
    </>
  );
}

type Shape = Exclude<CardSize, "card">;

/** A picture to save, square or tall. */
export function ImagePreview({ requestFor, alt }: { requestFor(size: Shape): PictureRequest; alt: string }) {
  const [shape, setShape] = useState<Shape>("square");
  return (
    <>
      <div className="w-full max-w-[260px]">
        <Segmented<Shape>
          label="Image shape"
          value={shape}
          onChange={setShape}
          segments={[
            { value: "square", label: "Square" },
            { value: "tall", label: "Tall" },
          ]}
        />
      </div>
      <SavedPicture key={shape} request={requestFor(shape)} shape={shape} alt={alt} />
    </>
  );
}

function SavedPicture({ request, shape, alt }: { request: PictureRequest; shape: Shape; alt: string }) {
  const picture = useCardPicture(request);
  const ready = picture.src !== null && !picture.loading;
  return (
    <>
      <CardPicture
        picture={picture}
        size={shape}
        alt={alt}
        className={cn("rounded-lg", shape === "square" ? "max-w-[330px]" : "max-w-[236px]")}
      />
      {/* No address until the picture is drawn, so a download can't save an error. */}
      <a
        href={ready ? `${request.url}&download=1` : undefined}
        aria-disabled={!ready || undefined}
        className={cn(
          buttonVariants({ variant: "outline" }),
          "h-11 rounded-full px-5 font-semibold aria-disabled:pointer-events-none aria-disabled:opacity-50",
        )}
      >
        <Download aria-hidden />
        Download image
      </a>
    </>
  );
}
