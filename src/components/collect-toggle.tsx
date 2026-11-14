"use client";

import { useCollectAction } from "@/components/celebration/celebration-context";
import { cn } from "@/lib/utils";

const SIZES = {
  /** Park header, sticky bar and the phone sheet. */
  lg: "min-h-12 text-base",
  /** The desktop map card. */
  md: "min-h-11 px-4 text-sm",
  /** Patch grid cells. */
  sm: "min-h-11 px-3.5 text-[13px] whitespace-nowrap",
} as const;

type CollectToggleProps = {
  slug: string;
  /** The park's short name; read aloud after the visible label ("Collect Zion"). */
  name: string;
  size?: keyof typeof SIZES;
  className?: string;
  /** Called just before the toggle, with whether the park was collected until now. */
  onBeforeToggle?: (wasCollected: boolean) => void;
};

/** The one Collect / "✓ Collected" toggle used on the map card, park page and patch grid. */
export function CollectToggle({ slug, name, size = "lg", className, onBeforeToggle }: CollectToggleProps) {
  const { toggle, isCollected } = useCollectAction();
  const collected = isCollected(slug);

  return (
    <button
      type="button"
      aria-pressed={collected}
      onClick={() => {
        onBeforeToggle?.(collected);
        toggle(slug);
      }}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center rounded-full font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        SIZES[size],
        collected
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "border-2 border-primary bg-(--collect-idle) text-primary hover:bg-accent",
        className,
      )}
    >
      {collected ? "✓ Collected" : "Collect"} <span className="sr-only">{name}</span>
    </button>
  );
}
