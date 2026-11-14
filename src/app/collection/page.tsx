import type { Metadata } from "next";

export const metadata: Metadata = { title: "Collection" };

export default function CollectionPage() {
  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-8 md:px-6">
      <h1 className="font-display text-4xl font-semibold text-primary">Collection</h1>
    </div>
  );
}
