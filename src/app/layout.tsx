import type { Metadata, Viewport } from "next";
import { Inter, Oswald } from "next/font/google";
import { SITE_NAME, SITE_URL, socialMeta } from "@/lib/site";
import { AppHeader } from "@/components/app-header";
import { AppProviders } from "@/components/app-providers";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { SiteFooter } from "@/components/site-footer";
import { SkipLink } from "@/components/skip-link";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: "Collect all 63 U.S. National Parks.",
  ...socialMeta(SITE_NAME, "Collect all 63 U.S. National Parks."),
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f2ec" },
    { media: "(prefers-color-scheme: dark)", color: "#14201c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${oswald.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <AppProviders>
            <SkipLink href="#content">Skip to content</SkipLink>
            <AppHeader />
            <main id="content" tabIndex={-1} className="flex flex-1 flex-col outline-none">{children}</main>
            <SiteFooter />
            <MobileTabBar />
          </AppProviders>
        </ThemeProvider>
      </body>
    </html>
  );
}
