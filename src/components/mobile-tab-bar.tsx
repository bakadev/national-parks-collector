"use client";

import Link from "next/link";
import { CurrentNav } from "@/components/current-nav";
import { NAV_ITEMS, type NavItem } from "@/components/nav-items";
import { cn } from "@/lib/utils";

// Map and Collection from the approved phone board (MobileHome.dc.html), Share from the share page mockup.
const ICONS: Record<NavItem["href"], React.ReactNode> = {
  "/": (
    <>
      <path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  "/collection": (
    <>
      <path d="M12 3l8 3v12l-8 3-8-3V6z" />
      <path d="M8 15l3-4 2 2 3-4" />
    </>
  ),
  "/share": <path d="M12 3v13M7 8l5-5 5 5M5 13v7h14v-7" />,
};

export function MobileTabBar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 box-content grid h-[66px] grid-cols-3 border-t border-border bg-card pb-[max(18px,env(safe-area-inset-bottom))] md:hidden"
    >
      <CurrentNav>
        {(isCurrent) =>
          NAV_ITEMS.map(({ href, label }) => {
            const current = isCurrent(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                  current ? "text-primary" : "text-muted-foreground",
                )}
              >
                {/* Current: a soft pill behind the icon, so it isn't told by colour alone. */}
                <span
                  data-slot="tab-marker"
                  className={cn("flex h-[30px] w-16 items-center justify-center rounded-full", current && "bg-primary/15")}
                >
                  <svg
                    aria-hidden
                    width={24}
                    height={24}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {ICONS[href]}
                  </svg>
                </span>
                {label}
              </Link>
            );
          })
        }
      </CurrentNav>
    </nav>
  );
}
