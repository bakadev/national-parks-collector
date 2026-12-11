import type { Metadata, Viewport } from "next";
import { Inter, Oswald } from "next/font/google";
import { AppHeader } from "@/components/app-header";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { SkipLink } from "@/components/skip-link";
import { ThemeProvider } from "@/components/theme-provider";
import { CollectionProvider } from "@/lib/collection/context";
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
  title: { default: "National Parks Collector", template: "%s · National Parks Collector" },
  description: "Collect all 63 U.S. National Parks.",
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
          <CollectionProvider>
            <CelebrationProvider>
              <SkipLink href="#content">Skip to content</SkipLink>
              <AppHeader />
              <main id="content" tabIndex={-1} className="flex flex-1 flex-col pb-24 outline-none md:pb-0">{children}</main>
              <MobileTabBar />
            </CelebrationProvider>
          </CollectionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
