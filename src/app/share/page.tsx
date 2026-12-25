import { socialMeta } from "@/lib/site";
import type { Metadata } from "next";
import Link from "next/link";
import { ShareSetup } from "@/components/share/setup/share-setup";
import { SharedCollectionView, linkClass } from "@/components/share/shared-collection-view";
import { cleanShareName, decodeShare, sharePath, shareTitle } from "@/lib/share";
import { CARD_SIZES, cardWords, guestCard, parseFeature } from "@/lib/share-card";
import { cardKey } from "@/server/share-picture";

type Search = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** The collection a share link describes, or null when the link is broken or empty. */
function readShare(search: Search) {
  const slugs = decodeShare(first(search.c));
  if (!slugs || slugs.length === 0) return null;
  const name = cleanShareName(first(search.n));
  return { slugs, name, title: shareTitle(name) };
}

/** With no `c` at all, this is where people set up their own share. */
const isSetup = (search: Search) => search.c === undefined;

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const search = await searchParams;
  if (isSetup(search)) return { title: "Share your collection" };
  const share = readShare(search);
  if (!share) return { title: "Shared collection" };
  const { title, description } = cardWords({ kind: "all" }, share.name || null, share.slugs);
  // The picture reads the same `c` and `n` as the page.
  const url = sharePath(share.slugs, share.name).replace("/share?", "/share/image?");
  return {
    title,
    description,
    ...socialMeta(title, description, {
      url: `${url}&v=${cardKey(guestCard(share.slugs, share.name))}`,
      ...CARD_SIZES.card,
      alt: `${title}. ${description}`,
    }),
  };
}

export default async function SharePage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  if (isSetup(search)) return <ShareSetup initialFeature={parseFeature(first(search.f))} />;
  const share = readShare(search);

  if (!share) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">This link doesn’t work</h1>
        <p className="text-[15px] text-muted-foreground">
          It may have been cut short when it was copied. Ask for the link again, or start a collection of your own.
        </p>
        <Link href="/" className={linkClass}>
          Go to the map
        </Link>
      </div>
    );
  }

  // The link carries no order, so A–Z decides which park's art a complete state shows.
  return <SharedCollectionView title={share.title} parks={[...share.slugs].sort()} />;
}
