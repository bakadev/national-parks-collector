export type NavItem = { href: "/" | "/collection" | "/share"; label: "Map" | "Collection" | "Share" };

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Map" },
  { href: "/collection", label: "Collection" },
  { href: "/share", label: "Share" },
];

/** Map is current only on `/`; the others on their page and anything under it. */
export function isCurrent(href: NavItem["href"], pathname: string | null): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const focusRing =
  "outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Plain text link with a quiet 2px primary underline when current: the header nav and the park jump bar. */
export function navLinkClass(current: boolean): string {
  return [
    "relative flex h-11 items-center rounded-lg px-3 text-sm font-semibold transition-colors",
    "after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:rounded-full after:transition-colors",
    focusRing,
    current ? "text-foreground after:bg-primary" : "text-muted-foreground after:bg-transparent hover:text-foreground",
  ].join(" ");
}
