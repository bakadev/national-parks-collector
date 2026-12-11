/** Ring and offset that stay visible on the green band (light) and the card band (dark). */
export const footerFocusRing =
  "outline-none focus-visible:ring-3 focus-visible:ring-white/70 focus-visible:ring-offset-2 focus-visible:ring-offset-primary dark:focus-visible:ring-ring/50 dark:focus-visible:ring-offset-card";

export const footerLink = `flex min-h-11 items-center rounded-sm text-[15px] underline-offset-4 hover:underline md:min-h-8 ${footerFocusRing}`;

export const footerHeading = "mb-2 text-[12px] font-semibold tracking-[0.12em] uppercase opacity-70";
