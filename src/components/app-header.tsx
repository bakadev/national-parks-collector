"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun, SunMoon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CurrentNav } from "@/components/current-nav";
import { NAV_ITEMS, navLinkClass } from "@/components/nav-items";
import { AccountControl } from "@/components/account/account-menu";
import { pageWidthClass } from "@/components/page-width";
import { cn } from "@/lib/utils";

const THEMES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

const focusRing =
  "outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

function AppearanceMenu() {
  const { theme, setTheme } = useTheme();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Appearance"
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent data-popup-open:bg-accent",
          focusRing,
        )}
      >
        <SunMoon aria-hidden className="size-[22px]" strokeWidth={2} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-auto min-w-48 rounded-xl p-1.5">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-[0.08em] uppercase">
            Appearance
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={(value) => setTheme(String(value))}>
            {THEMES.map(({ value, label, Icon }) => (
              <DropdownMenuRadioItem
                key={value}
                value={value}
                className="min-h-11 gap-2.5 rounded-lg px-2.5 text-sm font-medium md:min-h-9"
              >
                <Icon aria-hidden className="text-muted-foreground" />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppHeader() {
  return (
    <header className="border-b border-border bg-background">
      <div className={cn(pageWidthClass, "flex items-center justify-between gap-2 px-3 py-3.5 sm:gap-4 sm:px-4 md:px-6")}>
        <Link
          href="/"
          className={cn("-m-1 flex min-h-11 items-center gap-2 rounded-lg p-1 text-foreground md:gap-2.5", focusRing)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG mark */}
          <img src="/brand/mark.svg" alt="" width={34} height={34} className="size-7 md:size-[34px]" />
          {/* Scales with the viewport on phones so the name stays on one line beside the More and account buttons. */}
          <span className="font-display text-[clamp(11px,calc((100vw-160px)/13),17px)] leading-none font-semibold tracking-[0.04em] whitespace-nowrap md:text-xl">
            NATIONAL PARKS COLLECTOR
          </span>
        </Link>
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          {/* Text links with a quiet underline for the current page; the one filled button is Sign in. */}
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            <CurrentNav>
              {(isCurrent) =>
                NAV_ITEMS.map(({ href, label }) => {
                  const current = isCurrent(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={current ? "page" : undefined}
                      className={navLinkClass(current)}
                    >
                      {label}
                    </Link>
                  );
                })
              }
            </CurrentNav>
          </nav>
          <AppearanceMenu />
          <span aria-hidden className="mx-1 hidden h-6 w-px bg-border md:block" />
          <AccountControl />
        </div>
      </div>
    </header>
  );
}
