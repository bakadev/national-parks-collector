"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { isCurrent, type NavItem } from "@/components/nav-items";

type Links = (current: (href: NavItem["href"]) => boolean) => ReactNode;

/**
 * Hands its links a test for the page they're on. A shared snapshot lives at /share?c=…, which
 * is someone's collection and not this person's share page, so nothing is current there.
 */
export function CurrentNav({ children }: { children: Links }) {
  const pathname = usePathname();
  // Pages built ahead of time have no query to read, so they get the links from the fallback.
  return (
    <Suspense fallback={children((href) => href !== "/share" && isCurrent(href, pathname))}>
      <WithQuery pathname={pathname}>{children}</WithQuery>
    </Suspense>
  );
}

function WithQuery({ pathname, children }: { pathname: string | null; children: Links }) {
  const shared = useSearchParams().has("c");
  return children((href) => !(href === "/share" && shared) && isCurrent(href, pathname));
}
