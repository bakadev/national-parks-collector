"use client";

import { Bookmark } from "lucide-react";
import { useCollectAction } from "@/components/celebration/celebration-context";
import { useAccount } from "@/components/session-collection-provider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useViewOnly } from "@/lib/collection/view-only";
import { cn } from "@/lib/utils";
import { WISHLIST_LABEL } from "@/lib/wishlist";
import { useWishlist } from "./wishlist-context";

const VARIANTS = {
  /** Beside Collect in the desktop park header. */
  pill: "min-h-12 gap-2 border px-5 text-base font-semibold",
  /** The phone's sticky bar and the map card, which add the border. */
  icon: "size-11",
} as const;

type WishlistToggleProps = {
  slug: string;
  /** The park's short name; read aloud after the label ("Want to go Zion"). */
  name: string;
  variant: keyof typeof VARIANTS;
  className?: string;
  /**
   * Called before a tap that may open the sign-up prompt (anyone not known to be signed in),
   * so a host card can close first and the two never stack.
   */
  onBeforePrompt?: () => void;
};

/** The bookmark that puts a park on the wishlist. Not shown for collected parks or on shared collections. */
export function WishlistToggle({ slug, name, variant, className, onBeforePrompt }: WishlistToggleProps) {
  const { toggle, isWishlisted } = useWishlist();
  const { isCollected } = useCollectAction();
  const { status } = useAccount();
  const viewOnly = useViewOnly();
  if (viewOnly || isCollected(slug)) return null;
  const on = isWishlisted(slug);

  const button = (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        if (status !== "signed-in") onBeforePrompt?.();
        toggle(slug);
      }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border-(--map-search-border) text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
        VARIANTS[variant],
        className,
      )}
    >
      <Bookmark aria-hidden className={cn("size-5", on && "text-sunset")} fill={on ? "currentColor" : "none"} />
      <span className={cn(variant === "icon" && "sr-only")}>{WISHLIST_LABEL}</span> <span className="sr-only">{name}</span>
    </button>
  );
  if (variant === "pill") return button;
  // The icon alone doesn't say what it does. Screen readers already have the button's name.
  return (
    <Tooltip>
      <TooltipTrigger delay={300} render={button} />
      <TooltipContent className="font-medium">{WISHLIST_LABEL}</TooltipContent>
    </Tooltip>
  );
}
