import { HomeHero } from "@/components/home/home-hero";
import { HomeMap } from "@/components/home/home-map";
import { RecentlyCollected } from "@/components/home/recently-collected";
import { WishlistSection } from "@/components/home/wishlist-section";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-3.5 px-4 pt-4 pb-10 md:gap-8 md:px-6 md:pt-6 md:pb-14">
      <HomeHero />
      <HomeMap />
      <RecentlyCollected />
      <WishlistSection />
    </div>
  );
}
