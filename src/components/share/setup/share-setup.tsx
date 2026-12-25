"use client";

import { useId, useMemo, useState } from "react";
import { useAccount } from "@/components/session-collection-provider";
import { Button } from "@/components/ui/button";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { useCollection } from "@/lib/collection/context";
import { cleanShareName, parksInOrder, shareTitle } from "@/lib/share";
import { cardWords, earnedFeature, shareEnding, type CardSize, type CardStyle, type Feature } from "@/lib/share-card";
import { shareOptions } from "@/lib/share-options";
import { liveSharePath, useCopyLink, useLiveShare, type LiveShare } from "../use-live-share";
import { FeaturePicker } from "./feature-picker";
import { FullPreview } from "./full-preview";
import { GuestSetup } from "./guest-setup";
import { LinkControls } from "./link-controls";
import { AccountNothingToShare, NothingToShare } from "./nothing-to-share";
import { PageSwitches } from "./page-switches";
import { ImagePreview, MessagePreview, PagePreview, PreviewPane } from "./preview-pane";
import { LinkField, LinkReplaced, SendButtons } from "./send-buttons";
import { Group, SetupLayout, SetupLoading } from "./setup-layout";
import { StylePicker } from "./style-picker";
import { ownerPicture } from "./use-card-picture";

/** The page where people choose, preview and send their share. Nothing here turns sharing on but sending it. */
export function ShareSetup({ initialFeature }: { initialFeature: Feature }) {
  const { status, ready } = useAccount();
  const { collected, hydrated } = useCollection();
  if (!hydrated || status === "loading") return <SetupLoading />;
  if (status === "guest") {
    return collected.size > 0 ? <GuestSetup slugs={[...collected]} /> : <NothingToShare />;
  }
  // On a new device the account's parks take a moment to arrive.
  if (collected.size === 0) return ready ? <AccountNothingToShare /> : <SetupLoading />;
  return <AccountSetup initialFeature={initialFeature} />;
}

function AccountSetup({ initialFeature }: { initialFeature: Feature }) {
  const live = useLiveShare();
  if (live.share) return <LoadedSetup live={live} share={live.share} initialFeature={initialFeature} />;
  if (live.failed !== "load") return <SetupLoading />;
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">Share your collection</h1>
      <p role="alert" className="text-[15px] text-destructive">
        Couldn’t load your link.
      </p>
      <Button type="button" variant="outline" onClick={live.retry} className="h-11 rounded-full px-5 font-semibold">
        Try again
      </Button>
    </div>
  );
}

function LoadedSetup({
  live,
  share,
  initialFeature,
}: {
  live: LiveShare;
  share: NonNullable<LiveShare["share"]>;
  initialFeature: Feature;
}) {
  const { user } = useAccount();
  const { data } = useCollection();
  const isDesktop = useIsDesktop();
  const fieldId = useId();
  const [chosen, setChosen] = useState(initialFeature);
  const [previewing, setPreviewing] = useState(false);
  const [style, setStyle] = useState<CardStyle>("art");

  const parks = useMemo(() => parksInOrder(data), [data]);
  const options = useMemo(() => shareOptions(data), [data]);
  // What was chosen may not be earned: an old address, or a park removed in another tab.
  const feature = useMemo(() => earnedFeature(chosen, parks), [chosen, parks]);

  const name = (share.show.name && cleanShareName(user?.name)) || null;
  const words = cardWords(feature, name, parks);
  const picture = (s: CardStyle, size: CardSize) => ownerPicture(feature, s, size, { parks, name });
  const url = `${window.location.origin}${liveSharePath(share.code)}${shareEnding(feature, style)}`;
  const { copied, copy } = useCopyLink(url, fieldId);

  const onCopy = () => {
    // Copied first, inside the click. The link starts working a moment later.
    void copy();
    live.use();
  };
  const onShare = () => {
    // Asked for first: the app picked from the menu may fetch the card straight away.
    live.use();
    navigator.share({ title: words.title, url }).catch(() => {
      // Closed without sending, or not allowed here. The link is on either way, and the page says so.
    });
  };

  const field = <LinkField id={fieldId} url={url} />;
  const page = { title: shareTitle(name ?? ""), parks, show: share.show };
  const shown = { page, badges: options.badges.length, named: name !== null };

  return (
    <>
      <SetupLayout
        lead="One link, always up to date. Pick what to show off this time."
        preview={
          <PreviewPane
            message={<MessagePreview request={picture(style, "card")} words={words} />}
            page={<PagePreview {...shown} />}
            image={
              <ImagePreview requestFor={(size) => picture(style, size)} alt={`${words.title}. ${words.description}`} />
            }
          />
        }
        controls={
          <>
            <Group title="Show off" hideTitle>
              <FeaturePicker data={data} options={options} feature={feature} onChange={setChosen} />
            </Group>
            <Group title="Picture style">
              <StylePicker feature={feature} style={style} onChange={setStyle} pictureFor={(s) => picture(s, "card")} />
            </Group>
            <Group title="On your page">
              <PageSwitches show={share.show} onChange={live.setShow} failed={live.failed === "show"} />
            </Group>
            <Group title="Your link">
              {!isDesktop && share.state !== "off" && field}
              <LinkControls live={live} />
            </Group>
          </>
        }
        send={
          <>
            {isDesktop && share.state !== "off" && field}
            <Send
              live={live}
              state={share.state}
              copied={copied}
              onCopy={onCopy}
              onPreview={() => setPreviewing(true)}
              onShare={onShare}
            />
          </>
        }
      />
      <FullPreview {...shown} open={previewing} onOpenChange={setPreviewing} />
    </>
  );
}

function Send({
  live,
  state,
  copied,
  onCopy,
  onPreview,
  onShare,
}: {
  live: LiveShare;
  state: "new" | "on" | "off";
  copied: boolean;
  onCopy(): void;
  onPreview(): void;
  onShare(): void;
}) {
  // A link already on stays on when this request is lost, so only a new link needs the warning.
  const notOn = live.failed === "use" && state !== "on";
  return (
    <>
      {state === "off" ? (
        <Button
          type="button"
          disabled={live.busy}
          onClick={() => live.setEnabled(true)}
          className="h-[46px] rounded-full text-[15px] font-semibold"
        >
          Turn on sharing
        </Button>
      ) : (
        <SendButtons copied={copied} onCopy={onCopy} onPreview={onPreview} onShare={onShare} />
      )}
      {notOn && (
        <div role="alert" className="flex items-center justify-between gap-3 text-sm">
          <p className="font-semibold text-destructive">
            {copied ? "Link copied, but sharing didn’t turn on" : "Sharing didn’t turn on, so your link won’t open yet"}
          </p>
          <Button type="button" variant="outline" onClick={live.retry} className="h-11 rounded-full px-4 font-semibold">
            Try again
          </Button>
        </div>
      )}
      {live.replaced && state === "on" && <LinkReplaced />}
      <p role="status" className="text-sm text-muted-foreground empty:hidden max-md:text-center max-md:text-[13px]">
        {state === "off" && "Sharing is off. Nobody can open your link."}
        {state === "new" && !notOn && "Copying or sharing turns your link on."}
      </p>
    </>
  );
}
