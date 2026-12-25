import { socialMeta } from "@/lib/site";
import type { Metadata } from "next";
import Link from "next/link";
import { SharedCollectionView, linkClass } from "@/components/share/shared-collection-view";
import { shareTitle } from "@/lib/share";
import { CARD_SIZES, cardWords, earnedFeature, parseFeature, parseStyle, shareEnding } from "@/lib/share-card";
import { cardKey } from "@/server/share-picture";
import { lookUpShared } from "@/server/share-repo";

// A live link: always the owner's current parks, and gone the moment sharing is turned off.
export const dynamic = "force-dynamic";

type Search = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ code: string }>; searchParams: Promise<Search> };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const robots = { index: false, follow: false };
  const [{ code }, search] = await Promise.all([params, searchParams]);
  const shared = await lookUpShared(code);
  if (!shared) return { title: "Collection not shared", robots };
  // What the link shows off changes the picture and words only. One that no longer applies leaves no trace.
  const feature = earnedFeature(parseFeature(first(search.f)), shared.parks);
  const style = parseStyle(first(search.s));
  const { title, description } = cardWords(feature, shared.name, shared.parks);
  const ending = shareEnding(feature, style);
  const v = cardKey({ parks: shared.parks, ordered: true, name: shared.name, feature, style, size: "card" });
  return {
    title,
    description,
    robots,
    ...socialMeta(title, description, {
      url: `/c/${code}/image${ending}${ending ? "&" : "?"}v=${v}`,
      ...CARD_SIZES.card,
      alt: `${title}. ${description}`,
    }),
  };
}

export default async function SharedCodePage({ params }: Props) {
  const shared = await lookUpShared((await params).code);

  if (!shared) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">
          This collection isn’t shared
        </h1>
        <p className="text-[15px] text-muted-foreground">
          The owner may have turned sharing off or changed the link. Ask them for a new one, or start a collection of
          your own.
        </p>
        <Link href="/" className={linkClass}>
          Go to the map
        </Link>
      </div>
    );
  }

  return <SharedCollectionView title={shareTitle(shared.name ?? "")} parks={shared.parks} show={shared.show} visits={shared.visits} />;
}
