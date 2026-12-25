import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { NAV_ITEMS } from "@/components/nav-items";
import { FooterAccountLinks } from "@/components/site-footer-client";
import { footerFocusRing, footerHeading, footerLink } from "@/components/site-footer-styles";
import { pageWidthClass } from "@/components/page-width";
import { cn } from "@/lib/utils";

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-border bg-primary pb-24 text-white md:pb-0 dark:border-t dark:bg-card dark:text-foreground">
      <div className={cn(pageWidthClass, "px-4 py-10 md:px-6 md:py-14")}>
        <div className="flex flex-col gap-8 md:grid md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link href="/" className={cn("-m-1 flex min-h-11 items-center gap-2.5 rounded-lg p-1", footerFocusRing)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG mark */}
              <img src="/brand/mark.svg" alt="" width={32} height={32} className="size-8" />
              <span className="font-display font-semibold tracking-[0.04em]">NATIONAL PARKS COLLECTOR</span>
            </Link>
            <p className="mt-3 max-w-[32ch] text-[15px] opacity-80">
              Collect all 63 U.S. National Parks, one patch at a time.
            </p>
          </div>
          <nav aria-labelledby="footer-explore">
            <h2 id="footer-explore" className={footerHeading}>
              Explore
            </h2>
            <ul>
              {NAV_ITEMS.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className={footerLink}>
                    {href === "/share" ? "Share your collection" : label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-labelledby="footer-account">
            <h2 id="footer-account" className={footerHeading}>
              Your account
            </h2>
            <ul>
              <FooterAccountLinks />
            </ul>
          </nav>
          <nav aria-labelledby="footer-about">
            <h2 id="footer-about" className={footerHeading}>
              About
            </h2>
            <ul>
              <li>
                <Link href="/privacy" className={footerLink}>
                  Privacy
                </Link>
              </li>
              <li>
                <a href="https://www.nps.gov" target="_blank" rel="noreferrer" className={cn(footerLink, "gap-1.5")}>
                  Park info from NPS
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              </li>
            </ul>
          </nav>
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-white/15 pt-6 text-[13px] opacity-75 md:flex-row md:justify-between dark:border-border">
          <p>© {year} National Parks Collector</p>
          <p>Not affiliated with the National Park Service.</p>
        </div>
      </div>
    </footer>
  );
}
