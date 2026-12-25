import type { Metadata } from "next";
import { CollectionHeading } from "@/components/collection/collection-heading";
import { CollectionPatches } from "@/components/collection/collection-patches";
import { MilestoneGrid } from "@/components/collection/milestone-grid";
import { SignUpStrip } from "@/components/nudge/sign-up-strip";
import { pageWidthClass } from "@/components/page-width";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Collection" };

export default function CollectionPage() {
  return (
    <div className={cn(pageWidthClass, "flex flex-col gap-[22px] px-4 pt-[18px] pb-6 md:gap-10 md:px-6 md:pt-8 md:pb-16")}>
      <CollectionHeading />
      <SignUpStrip />
      <MilestoneGrid />
      <CollectionPatches />
    </div>
  );
}
