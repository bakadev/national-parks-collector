import { HomeHero } from "@/components/home/home-hero";
import { HomeMap } from "@/components/home/home-map";
import { RecentlyCollected } from "@/components/home/recently-collected";
import { WishlistSection } from "@/components/home/wishlist-section";
import { pageWidthClass } from "@/components/page-width";
import { cn } from "@/lib/utils";

export default function Home() {
  return (
    <div className={cn(pageWidthClass, "flex flex-col gap-3.5 px-4 pt-4 pb-10 md:gap-8 md:px-6 md:pt-6 md:pb-14")}>
      <HomeHero />
      <HomeMap />
      <RecentlyCollected />
      <WishlistSection />
    </div>
  );
}
