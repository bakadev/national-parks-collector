import type { Metadata } from "next";
import Link from "next/link";
import { SharedCollectionView, linkClass } from "@/components/share/shared-collection-view";
import { cleanShareName, shareSummary, shareTitle } from "@/lib/share";
import { findShared } from "@/server/share-repo";

// A live link: always the owner's current parks, and gone the moment sharing is turned off.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

/** The shared collection for a URL code. Anything that isn't a live code is null, never an error. */
async function lookup(params: Props["params"]) {
  const { code } = await params;
  let decoded: string;
  try {
    decoded = decodeURIComponent(code);
  } catch {
    return null;
  }
  return findShared(decoded);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const robots = { index: false, follow: false };
  const shared = await lookup(params);
  if (!shared) return { title: "Collection not shared", robots };
  const title = shareTitle(cleanShareName(shared.name));
  const summary = shareSummary(Object.keys(shared.data.parks));
  return {
    title,
    description: summary,
    robots,
    openGraph: { title, description: summary, type: "website" },
    twitter: { card: "summary", title, description: summary },
  };
}

export default async function SharedCodePage({ params }: Props) {
  const shared = await lookup(params);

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

  return <SharedCollectionView title={shareTitle(cleanShareName(shared.name))} data={shared.data} />;
}
