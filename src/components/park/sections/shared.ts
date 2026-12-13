/** Headings are jump-bar targets: `scroll-mt` lands them below the sticky bar. */
export const h2Class = "scroll-mt-[64px] font-display text-xl font-semibold md:text-[26px] md:tracking-[0.02em]";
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
