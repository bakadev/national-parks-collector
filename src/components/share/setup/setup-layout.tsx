"use client";

import type { ReactNode } from "react";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { pageWidthClass } from "@/components/page-width";
import { cn } from "@/lib/utils";

/**
 * The share page's shape. Desktop: controls on the left, preview and buttons on the right, which
 * stay in view. Phone: preview, controls, and the buttons pinned above the tab bar until the end
 * of the page, so nothing is ever hidden beneath them.
 */
export function SetupLayout({
  lead,
  preview,
  controls,
  send,
}: {
  lead: string;
  preview: ReactNode;
  controls: ReactNode;
  send: ReactNode;
}) {
  const isDesktop = useIsDesktop();
  return (
    <div className={cn(pageWidthClass, "flex flex-col gap-[22px] px-4 pt-[18px] md:gap-7 md:px-6 md:pt-10 md:pb-16")}>
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">Share your collection</h1>
        <p className="text-[15px] text-muted-foreground">{lead}</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] md:gap-9">
        <div className="flex flex-col gap-3.5 md:sticky md:top-6 md:order-2">
          {preview}
          {isDesktop && send}
        </div>
        <div className="flex flex-col gap-6">{controls}</div>
      </div>
      {!isDesktop && (
        <div className="sticky bottom-[calc(67px+max(18px,env(safe-area-inset-bottom)))] z-30 -mx-4 flex flex-col gap-1.5 border-t border-border bg-card px-4 py-2.5">
          {send}
        </div>
      )}
    </div>
  );
}

/** `hideTitle` keeps the heading for screen readers only. */
export function Group({ title, hideTitle, children }: { title: string; hideTitle?: boolean; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className={hideTitle ? "sr-only" : "text-base font-semibold"}>{title}</h2>
      {children}
    </section>
  );
}

/** Held space while the session, parks or link load. */
export function SetupLoading() {
  return (
    <div className={cn(pageWidthClass, "flex flex-col gap-6 px-4 pt-[18px] pb-10 md:px-6 md:pt-10")} aria-busy>
      <h1 className="font-display text-[30px] leading-[1.05] font-semibold md:text-5xl">Share your collection</h1>
      <div aria-hidden className="grid animate-pulse gap-6 motion-reduce:animate-none md:grid-cols-2 md:gap-9">
        <div className="h-80 rounded-[18px] bg-muted md:order-2" />
        <div className="h-80 rounded-[18px] bg-muted/60" />
      </div>
    </div>
  );
}
