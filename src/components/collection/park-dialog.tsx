"use client";

import { ArrowRight, Plus, Share2, XIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useCollectAction } from "@/components/celebration/celebration-context";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Patch } from "@/components/patch";
import { useAccount } from "@/components/session-collection-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { editDraft, isChanged, newDraft, type Draft } from "@/components/visits/visit-draft";
import { VisitForm } from "@/components/visits/visit-form";
import { VisitInvite } from "@/components/visits/visit-invite";
import { VisitList } from "@/components/visits/visit-list";
import { useVisits } from "@/components/visits/visits-context";
import type { Park } from "@/data/parks";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { useCollection } from "@/lib/collection/context";
import { getPark } from "@/lib/parks";
import { shareEnding } from "@/lib/share-card";
import { visitSummary } from "@/lib/visits";

const closeClass =
  "absolute top-3 right-3 z-10 flex size-11 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50";

type ParkDialogProps = {
  /** The park named in the address, if any. Opens only when it is a collected one. */
  slug: string | null;
  onClose(): void;
  /** Puts a park back in the address, when Back took it out while a visit was being written. */
  onReopen(slug: string): void;
};

/** A collected park, with its visits: a dialog at `md` and up, a bottom sheet on phones. */
export function ParkDialog({ slug, onClose, onReopen }: ParkDialogProps) {
  const isDesktop = useIsDesktop();
  const { status, ready } = useAccount();
  const { collected, hydrated } = useCollection();
  const { toggle } = useCollectAction();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [discard, setDiscard] = useState<{ open: boolean; editing: boolean; then: () => void }>({
    open: false,
    editing: false,
    then: () => {},
  });
  // Kept while closing, so the exit animation has content.
  const [shown, setShown] = useState<Park | null>(null);
  const unsaved = draft !== null && isChanged(draft);

  const [lastSlug, setLastSlug] = useState(slug);
  if (slug !== lastSlug) {
    setLastSlug(slug);
    // Closing any other way has already asked (and cleared the draft), so this is the browser's Back.
    if (slug === null && unsaved) setDiscard({ open: true, editing: draft.id !== null, then: onClose });
    else if (slug !== shown?.slug || !unsaved) setDraft(null);
  }
  const reopen = slug === null && unsaved ? shown?.slug : undefined;
  useEffect(() => {
    if (reopen) onReopen(reopen);
  }, [reopen, onReopen]);

  // Reloading or closing the tab: the browser asks in its own words.
  useEffect(() => {
    if (!unsaved) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsaved]);

  const park = getPark(slug ?? reopen ?? "");
  // A visit being written keeps the window open, even if the session (and so the collection) has gone.
  const open = !!park && (collected.has(park.slug) || draft !== null);
  if (open && park !== shown) setShown(park);

  // An address naming a park that can't be opened is tidied, or collecting it later would pop this open.
  const known = hydrated && (status === "guest" || (status === "signed-in" && ready));
  useEffect(() => {
    if (slug && !open && known) onClose();
  }, [slug, open, known, onClose]);

  /** Does it now, or after asking when that would lose something typed. */
  const leave = (then: () => void) => {
    if (unsaved) setDiscard({ open: true, editing: draft.id !== null, then });
    else then();
  };

  // Removing waits until this window has closed, so its own question isn't opened underneath.
  const removeNext = useRef<string | null>(null);
  const onClosed = (isOpen: boolean) => {
    if (isOpen || !removeNext.current) return;
    const next = removeNext.current;
    removeNext.current = null;
    toggle(next);
  };

  if (!shown) return null;

  const parts = isDesktop
    ? { Title: DialogTitle, Description: DialogDescription, Close: DialogClose }
    : { Title: DrawerTitle, Description: DrawerDescription, Close: DrawerClose };
  const content = (
    <>
      <ParkDialogContent
        {...parts}
        park={shown}
        draft={draft}
        setDraft={setDraft}
        onCancelDraft={() => leave(() => setDraft(null))}
        onRemove={() => {
          removeNext.current = shown.slug;
          onClose();
        }}
      />
      <ConfirmDialog
        open={discard.open}
        title={discard.editing ? "Discard your changes?" : "Discard this visit?"}
        description="What you’ve written won’t be saved."
        keep="Keep writing"
        confirm="Discard"
        onKeep={() => setDiscard((d) => ({ ...d, open: false }))}
        onConfirm={() => {
          setDiscard((d) => ({ ...d, open: false }));
          setDraft(null);
          discard.then();
        }}
      />
    </>
  );
  const finalFocus = () => document.querySelector<HTMLElement>(`[data-park-link="${shown.slug}"]`) ?? true;
  const frame = {
    open,
    onOpenChange: (next: boolean, details: { cancel(): void }) => {
      if (next) return;
      if (unsaved) details.cancel();
      leave(onClose);
    },
    onOpenChangeComplete: onClosed,
  };

  if (isDesktop) {
    return (
      <Dialog {...frame}>
        <DialogContent
          showCloseButton={false}
          finalFocus={finalFocus}
          className="flex max-h-[calc(100dvh-3rem)] flex-col gap-4 overflow-y-auto rounded-[22px] p-6 text-base sm:max-w-[480px]"
        >
          {content}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer {...frame}>
      <DrawerContent finalFocus={finalFocus} className="rounded-t-[22px]! border-t-0! bg-card">
        <div className="relative flex flex-col gap-4 overflow-y-auto px-5 pt-2.5 pb-[max(16px,env(safe-area-inset-bottom))] text-base">
          <div aria-hidden className="h-[5px] w-10 shrink-0 self-center rounded-full bg-(--map-search-border)" />
          {content}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

type Text = ComponentType<{ className?: string; children?: ReactNode; "aria-live"?: "polite" }>;

function ParkDialogContent({
  park,
  draft,
  setDraft,
  onCancelDraft,
  onRemove,
  Title,
  Description,
  Close,
}: {
  park: Park;
  draft: Draft | null;
  setDraft(update: Draft | null | ((d: Draft | null) => Draft | null)): void;
  onCancelDraft(): void;
  onRemove(): void;
  Title: Text;
  Description: Text;
  Close: ComponentType<{ className?: string; children?: ReactNode }>;
}) {
  const { state, shown, visitsFor, add, update, remove, reload } = useVisits();
  const visits = visitsFor(park.slug);
  const addButton = useRef<HTMLButtonElement>(null);
  const focusAdd = useCallback(() => addButton.current?.focus(), []);

  // Leaving the form puts focus back on the button that opens it.
  const writing = draft !== null;
  const wasWriting = useRef(writing);
  useEffect(() => {
    if (wasWriting.current && !writing) focusAdd();
    wasWriting.current = writing;
  }, [writing, focusAdd]);

  const summary = {
    off: "Collected",
    loading: "Loading your visits…",
    failed: "Couldn’t load your visits.",
    ready: visitSummary(visits),
  }[state];

  return (
    <>
      <Close className={closeClass}>
        <XIcon aria-hidden className="size-5" />
        <span className="sr-only">Close</span>
      </Close>
      <div className="flex items-center gap-4 pr-11">
        <span aria-hidden className="shrink-0">
          <Patch slug={park.slug} name={park.name} collected size="md" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <Title className="m-0 font-display text-[28px] leading-tight font-semibold">{park.name}</Title>
          <Description aria-live="polite" className="m-0 text-[15px] text-muted-foreground">
            {summary}
          </Description>
        </div>
      </div>

      {draft ? (
        <VisitForm
          key={draft.id ?? "new"}
          draft={draft}
          shown={shown}
          onChange={setDraft}
          onSave={async (input) => {
            await (draft.id === null ? add(park.slug, input) : update(draft.id, input));
            // Only this draft: another may have been started since.
            setDraft((d) => (d === draft ? null : d));
          }}
          onCancel={onCancelDraft}
        />
      ) : state === "failed" ? (
        <Button type="button" variant="outline" onClick={() => void reload()} className="h-11 rounded-full px-4 font-semibold">
          Try again
        </Button>
      ) : (
        state === "ready" && (
          <Button ref={addButton} type="button" onClick={() => setDraft(newDraft())} className="h-[46px] shrink-0 rounded-full px-4 text-[15px] font-semibold">
            <Plus aria-hidden />
            Add a visit
          </Button>
        )
      )}

      {state === "off" && !draft ? (
        <VisitInvite />
      ) : (
        <VisitList
          visits={draft?.id ? visits.filter((v) => v.id !== draft.id) : visits}
          readOnly={writing}
          onEdit={(visit) => setDraft(editDraft(visit))}
          onDelete={(visit) => remove(visit.id)}
          // The whole visit as it is listed here, so what goes public is what was read.
          onShow={({ id, year, month, day, note }, on) => update(id, { year, month, day, note, public: on })}
          focusFallback={focusAdd}
        />
      )}

      {!writing && (
        // The phone park bar's row: the action on the left, round outlined icons on the right.
        <div className="flex items-center justify-end gap-2.5 border-t border-border pt-4">
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full border border-destructive/50 px-3 text-sm leading-tight font-semibold text-destructive outline-none hover:bg-destructive/10 focus-visible:ring-3 focus-visible:ring-destructive/30 md:min-h-11"
          >
            Remove from collection
          </button>
          {state !== "off" && (
            <IconLink href={`/share${shareEnding({ kind: "park", slug: park.slug }, "art")}`} label="Share this park" icon={Share2} />
          )}
          <IconLink href={`/parks/${park.slug}`} label={`View ${park.name} park page`} tip="Park page" icon={ArrowRight} />
        </div>
      )}
    </>
  );
}

/** A round outlined icon, named for screen readers and, on hover, for everyone else. */
function IconLink({ href, label, tip = label, icon: Icon }: { href: string; label: string; tip?: string; icon: LucideIcon }) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={300}
        render={
          <Link
            href={href}
            aria-label={label}
            className="flex size-12 shrink-0 items-center justify-center rounded-full border border-(--map-search-border) text-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 md:size-11"
          />
        }
      >
        <Icon aria-hidden className="size-5" />
      </TooltipTrigger>
      <TooltipContent className="font-medium">{tip}</TooltipContent>
    </Tooltip>
  );
}
