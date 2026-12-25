"use client";

import { Check, Lock } from "lucide-react";
import { useId, useState } from "react";
import { SignInButton } from "@/components/account/sign-in-button";
import { Input } from "@/components/ui/input";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { milestoneProgress, MILESTONES } from "@/lib/milestones";
import { cleanShareName, orderedCollection, SHARE_NAME_KEY, SHARE_NAME_MAX, sharePath, shareTitle } from "@/lib/share";
import { cardWords } from "@/lib/share-card";
import { cn } from "@/lib/utils";
import { useCopyLink } from "../use-live-share";
import { FullPreview } from "./full-preview";
import { MessagePreview, PagePreview, PreviewPane } from "./preview-pane";
import { segmentClass, segmentedListClass } from "./segmented";
import { LinkField, SendButtons } from "./send-buttons";
import { Group, SetupLayout } from "./setup-layout";
import { SharePrompt } from "./share-prompt";

/** Typing in the name asks for one new picture, this long after the last key. */
const TYPING_MS = 600;

const WITH_ACCOUNT = [
  "Show off one park, badge or finished state",
  "Three picture styles, plus images to download",
  "One link that keeps up as you collect",
];

function storedName(): string {
  try {
    return cleanShareName(window.localStorage.getItem(SHARE_NAME_KEY));
  } catch {
    return "";
  }
}

function Locked({ children, onClick, className }: { children: string; onClick(): void; className?: string }) {
  return (
    <button type="button" aria-label={`${children}, sign up to use`} onClick={onClick} className={cn(segmentClass, className)}>
      <Lock aria-hidden className="size-3.5" />
      {children}
    </button>
  );
}

/** A guest's share: a snapshot of the whole collection. The link holds everything, so nothing is saved. */
export function GuestSetup({ slugs }: { slugs: readonly string[] }) {
  const isDesktop = useIsDesktop();
  const [name, setName] = useState(storedName);
  const [previewing, setPreviewing] = useState(false);
  const [asking, setAsking] = useState(false);
  const nameId = useId();
  const fieldId = useId();

  // A guest's link carries no order, so theirs goes A–Z everywhere.
  const parks = [...slugs].sort();
  const clean = cleanShareName(name);
  const words = cardWords({ kind: "all" }, clean || null, parks);
  const url = `${window.location.origin}${sharePath(parks, clean)}`;
  const { copied, copy } = useCopyLink(url, fieldId);
  const collection = orderedCollection(parks);
  const badges = MILESTONES.filter((m) => milestoneProgress(m, collection).unlocked).length;
  const ask = () => setAsking(true);

  const onName = (value: string) => {
    setName(value);
    try {
      window.localStorage.setItem(SHARE_NAME_KEY, cleanShareName(value));
    } catch {
      // Private mode or a full disk: the name just isn't remembered.
    }
  };
  const onShare = () => {
    navigator.share({ title: words.title, url }).catch(() => {
      // Closed without sending, or not allowed here.
    });
  };

  const page = { title: shareTitle(clean), parks, show: { map: true, milestones: true }, visits: [] };
  const shown = { page, badges, named: clean !== "" };
  const field = <LinkField id={fieldId} url={url} />;

  return (
    <>
      <SetupLayout
        lead="Friends see the parks you’ve collected so far."
        preview={
          <PreviewPane
            message={
              <MessagePreview
                request={{ url: "/api/share/preview", body: JSON.stringify({ parks, name: clean }) }}
                words={words}
                settleMs={TYPING_MS}
              />
            }
            page={<PagePreview {...shown} />}
            locked={<Locked onClick={ask}>Image</Locked>}
          />
        }
        controls={
          <>
            <div className="flex flex-col gap-2.5">
              <label htmlFor={nameId} className="text-base font-semibold">
                Your name <span className="text-sm font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input
                id={nameId}
                value={name}
                onChange={(e) => onName(e.target.value)}
                maxLength={SHARE_NAME_MAX}
                autoComplete="given-name"
                placeholder="Shown as “Your name’s collection”"
                className="h-11 rounded-xl"
              />
            </div>
            {!isDesktop && <Group title="Your link">{field}</Group>}
            <section className="flex flex-col gap-3 rounded-[18px] border border-border bg-card p-[18px]">
              <h2 className="font-display text-[21px] leading-tight font-semibold">Make it yours</h2>
              <ul className="flex flex-col gap-2 text-[15px]">
                {WITH_ACCOUNT.map((line) => (
                  <li key={line} className="flex gap-2">
                    <Check aria-hidden className="mt-1 size-4 shrink-0 text-primary" />
                    {line}
                  </li>
                ))}
              </ul>
              <SignInButton label="Continue with Google" callbackURL="/share" className="self-start" />
              <p className="text-sm text-muted-foreground">
                Free. The {parks.length === 1 ? "park" : `${parks.length} parks`} you’ve collected{" "}
                {parks.length === 1 ? "comes" : "come"} with you.
              </p>
            </section>
            <Group title="Show off">
              <div className={segmentedListClass}>
                <span data-checked="" className={cn(segmentClass, "cursor-default")}>
                  Everything
                </span>
                {["Park", "Badge", "State"].map((kind) => (
                  <Locked key={kind} onClick={ask}>
                    {kind}
                  </Locked>
                ))}
              </div>
            </Group>
          </>
        }
        send={
          <>
            {isDesktop && field}
            <SendButtons
              copied={copied}
              onCopy={() => void copy()}
              onPreview={() => setPreviewing(true)}
              onShare={onShare}
            />
            <p className="text-sm text-muted-foreground max-md:text-center max-md:text-[13px]">
              A snapshot of today. Parks you add later need a new link.
            </p>
          </>
        }
      />
      <FullPreview {...shown} open={previewing} onOpenChange={setPreviewing} />
      <SharePrompt slug={parks[0]} open={asking} onOpenChange={setAsking} />
    </>
  );
}
