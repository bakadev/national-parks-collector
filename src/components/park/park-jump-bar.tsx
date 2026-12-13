"use client";

import { useEffect, useRef, useState } from "react";
import { navLinkClass } from "@/components/nav-items";
import { cn } from "@/lib/utils";

export type JumpSection = { id: string; label: string };

/** A heading counts as reached once its top is within this many px of the viewport top (just under the bar). */
const LINE = 72;
/** How long a click keeps its link current while the page jumps, if `scrollend` never comes. */
const CLICK_LOCK_MS = 1000;

/**
 * The reached heading nearest the line; the first section while none is reached. Headings side by side
 * (About beside Plan your visit on desktop) tie: the last-clicked one wins, else the earlier one.
 */
function currentSection(ids: string[], clicked: string | undefined): string | undefined {
  let best: string | undefined;
  let bestTop = -Infinity;
  for (const id of ids) {
    const top = document.getElementById(id)?.getBoundingClientRect().top;
    if (top === undefined || top > LINE) continue;
    if (top > bestTop || (top === bestTop && id === clicked)) {
      best = id;
      bestTop = top;
    }
  }
  return best ?? ids[0];
}

/**
 * "On this page" links to the park's live sections. Spans the window and sticks to its top, with an
 * edge-to-edge hairline and the brand mark ("Back to top") once stuck; its contents sit in the 1120px
 * page column. On phones it scrolls sideways. The current section gets the header nav's underline.
 */
export function ParkJumpBar({ sections }: { sections: JumpSection[] }) {
  const navRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const clickLock = useRef(false);
  const clicked = useRef<string | undefined>(undefined);
  /** Ends the current click lock early: drops its scrollend listener and timer. */
  const releaseClick = useRef<(() => void) | null>(null);
  const [active, setActive] = useState<string | undefined>();
  const [stuck, setStuck] = useState(false);
  const key = sections.map((s) => s.id).join(" ");
  const show = sections.length >= 2;

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const update = () => setStuck(window.scrollY > 0 && nav.getBoundingClientRect().top <= 0);
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [show]);

  useEffect(() => {
    if (!show || typeof IntersectionObserver === "undefined") return;
    const ids = key.split(" ");
    const observer = new IntersectionObserver(
      () => {
        if (!clickLock.current) setActive(currentSection(ids, clicked.current));
      },
      // Fires as a heading's top crosses the line and as it enters or leaves the viewport.
      { rootMargin: `-${LINE}px 0px 0px 0px`, threshold: [0, 1] },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [key, show]);

  useEffect(() => () => releaseClick.current?.(), []);

  // Keep the current link in view when the bar scrolls sideways on phones.
  useEffect(() => {
    const list = listRef.current;
    const link = active ? list?.querySelector<HTMLElement>(`a[href="#${active}"]`) : null;
    if (!list || !link || typeof list.scrollTo !== "function") return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({
      left: link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2,
      behavior: reduce ? "auto" : "smooth",
    });
  }, [active]);

  if (!show) return null;

  /** Back to the top, landing keyboard focus on the page title (else the main landmark). */
  function toTop() {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    const target = document.querySelector<HTMLElement>("main h1, h1") ?? document.getElementById("content");
    if (!target) return;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }

  function onClick(id: string) {
    setActive(id);
    clicked.current = id;
    releaseClick.current?.();
    clickLock.current = true;
    const release = () => {
      clickLock.current = false;
      window.removeEventListener("scrollend", release);
      clearTimeout(timer);
      releaseClick.current = null;
    };
    const timer = setTimeout(release, CLICK_LOCK_MS);
    window.addEventListener("scrollend", release);
    releaseClick.current = release;
  }

  return (
    <nav
      ref={navRef}
      data-slot="park-jump-bar"
      aria-label="On this page"
      className={cn(
        "sticky top-0 z-20 border-b bg-background transition-colors",
        stuck ? "border-border" : "border-transparent",
      )}
    >
      {/* The page column's width without its padding. */}
      <div data-slot="page-column" className="mx-auto flex w-full max-w-[1120px] items-center">
        {/*
          The brand mark: "Back to top", shown only while the bar is stuck. Its slot is always reserved,
          so the links never shift as it fades; the mark's left edge sits on the page column's text edge
          (a 44px target, the 24px mark centred: 16px − 10px on phones, 24px − 10px on desktop).
        */}
        <button
          type="button"
          aria-label="Back to top"
          onClick={toTop}
          inert={!stuck}
          aria-hidden={stuck ? undefined : true}
          tabIndex={stuck ? undefined : -1}
          className={cn(
            "ml-1.5 flex size-11 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:ml-3.5",
            "transition-opacity duration-200 motion-reduce:transition-none",
            stuck ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a tiny static SVG, as in the app header */}
          <img src="/brand/mark.svg" alt="" width={24} height={24} className="size-6" />
        </button>
        {/* Phones: a sideways scroll with no scrollbar and a soft fade at the right edge. Desktop: roomier links. */}
        <ul
          ref={listRef}
          className="no-scrollbar relative flex min-w-0 flex-1 overflow-x-auto px-1 py-1 max-md:pr-8 max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-32px),transparent)] md:gap-2"
        >
          {sections.map(({ id, label }) => {
            const current = id === active;
            return (
              <li key={id} className="shrink-0">
                <a
                  href={`#${id}`}
                  aria-current={current ? "location" : undefined}
                  onClick={() => onClick(id)}
                  className={cn(navLinkClass(current), "whitespace-nowrap")}
                >
                  {label}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
