import { pageWidthClass } from "@/components/page-width";

/**
 * The page's content column. The jump bar sits outside it so it can span the window,
 * with its links in a column of the same width.
 */
export const pageColumnClass = `${pageWidthClass} px-4 md:px-6`;
/**
 * Headings are jump-bar targets. The page's scroll-padding-top already clears the sticky bar
 * (globals.css); `scroll-mt` adds a little air, so a heading lands 64px from the top.
 */
export const h2Class = "scroll-mt-[11px] font-display text-xl font-semibold md:text-[26px] md:tracking-[0.02em]";
export const labelClass = "text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase";
export const linkClass =
  "self-start rounded-sm text-sm font-semibold text-primary outline-none hover:text-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50";
export const bodyClass = "max-w-[68ch] text-[15px] leading-[1.6] text-(--park-body) md:text-base md:leading-[1.65]";

/** Paragraphs from NPS plain text (blank lines or single newlines). */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}
