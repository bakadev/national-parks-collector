export type NavItem = { href: "/" | "/collection"; label: "Map" | "Collection" };

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Map" },
  { href: "/collection", label: "Collection" },
];

/** Map is current only on `/`; Collection on `/collection` and anything under it. */
export function isCurrent(href: NavItem["href"], pathname: string | null): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
