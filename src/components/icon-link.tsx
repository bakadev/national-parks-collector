"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** A round outlined icon, named for screen readers and, on hover, for everyone else. */
export function IconLink({
  href,
  label,
  tip = label,
  icon: Icon,
  onClick,
}: {
  href: string;
  label: string;
  tip?: string;
  icon: LucideIcon;
  onClick?(): void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        delay={300}
        render={
          <Link
            href={href}
            onClick={onClick}
            aria-label={label}
            className="flex size-12 shrink-0 items-center justify-center rounded-full border border-(--map-search-border) text-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 md:size-11"
          />
        }
      >
        <Icon aria-hidden className="size-5" />
      </TooltipTrigger>
      <TooltipContent className="font-medium">{tip}</TooltipContent>
    </Tooltip>
  );
}
