import type { Metadata } from "next";
import Link from "next/link";
import { SharedCollectionView, linkClass } from "@/components/share/shared-collection-view";
import { cleanShareName, decodeShare, shareSummary, shareTitle, sharedCollection } from "@/lib/share";

type Search = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** The collection a share link describes, or null when the link is broken or empty. */
function readShare(search: Search) {
  const slugs = decodeShare(first(search.c));
  if (!slugs || slugs.length === 0) return null;
  const name = cleanShareName(first(search.n));
  return { slugs, name, title: shareTitle(name), summary: shareSummary(slugs) };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const share = readShare(await searchParams);
  if (!share) return { title: "Shared collection" };
  return {
    title: share.title,
    description: share.summary,
    openGraph: {
      title: share.title,
      description: share.summary,
      type: "website",
    },
    twitter: {
      card: "summary",
      title: share.title,
      description: share.summary,
    },
  };
}

export default async function SharePage({ searchParams }: { searchParams: Promise<Search> }) {
  const share = readShare(await searchParams);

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

  return <SharedCollectionView title={share.title} data={sharedCollection(share.slugs)} />;
}
