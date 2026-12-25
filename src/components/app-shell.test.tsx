import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/", search: "" }));
const theme = vi.hoisted(() => ({ setTheme: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "system", resolvedTheme: "light", setTheme: theme.setTheme }),
  ThemeProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/session-collection-provider", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/session-collection-provider")>()),
  useAccount: () => ({ status: "guest", user: null, signOut: vi.fn(), refreshUser: vi.fn() }),
}));
vi.mock("@/lib/auth-client", () => ({
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
  useSession: () => ({ data: null, isPending: false, refetch: vi.fn() }),
}));
vi.mock("next/font/google", () => ({
  Inter: () => ({ variable: "font-inter" }),
  Oswald: () => ({ variable: "font-oswald" }),
}));

import { AppHeader } from "@/components/app-header";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import robots from "@/app/robots";
import RootLayout, { metadata } from "@/app/layout";
import { renderToStaticMarkup } from "react-dom/server";

function renderShell() {
  const header = render(<AppHeader />).container;
  const tabs = render(<MobileTabBar />).container;
  return { header: within(header), tabs: within(tabs) };
}

describe("app shell", () => {
  beforeEach(() => {
    nav.pathname = "/";
    nav.search = "";
    theme.setTheme.mockReset();
  });
  afterEach(cleanup);

  test("on /collection, Collection is current in the header and the tab bar, Map is not", () => {
    nav.pathname = "/collection";
    const { header, tabs } = renderShell();
    for (const scope of [header, tabs]) {
      expect(scope.getByRole("link", { name: "Collection" })).toHaveAttribute("aria-current", "page");
      expect(scope.getByRole("link", { name: "Map" })).not.toHaveAttribute("aria-current");
    }
  });

  test("both list Map, Collection and Share, in that order", () => {
    const { header, tabs } = renderShell();
    for (const scope of [header, tabs]) {
      const links = within(scope.getByRole("navigation", { name: "Main" })).getAllByRole("link");
      expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
        ["Map", "/"],
        ["Collection", "/collection"],
        ["Share", "/share"],
      ]);
    }
  });

  test.each([
    ["", ["Share"]],
    ["f=park-zion", ["Share"]],
    // Someone else's snapshot is not this person's share page.
    ["c=1AQAAAAAAAAA&n=Rae", []],
    ["c=", []],
  ])("on /share?%s, current is %j", (search, current) => {
    nav.pathname = "/share";
    nav.search = search;
    const { header, tabs } = renderShell();
    for (const scope of [header, tabs]) {
      const links = within(scope.getByRole("navigation", { name: "Main" })).getAllByRole("link");
      expect(links.filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.textContent)).toEqual(current);
    }
  });

  test("the tab bar marks the current tab with a pill, and only that one", () => {
    nav.pathname = "/collection";
    const { tabs } = renderShell();
    const marked = tabs.getAllByRole("link").filter((a) => a.querySelector("[data-slot=tab-marker]")?.classList.contains("bg-primary/15"));
    expect(marked.map((a) => a.textContent)).toEqual(["Collection"]);
  });

  test("on /parks/zion, neither link is current", () => {
    nav.pathname = "/parks/zion";
    const { header, tabs } = renderShell();
    for (const scope of [header, tabs]) {
      expect(scope.getByRole("link", { name: "Map" })).not.toHaveAttribute("aria-current");
      expect(scope.getByRole("link", { name: "Collection" })).not.toHaveAttribute("aria-current");
    }
  });

  test("on /, Map is current in the header and the tab bar, Collection is not", () => {
    nav.pathname = "/";
    const { header, tabs } = renderShell();
    for (const scope of [header, tabs]) {
      expect(scope.getByRole("link", { name: "Map" })).toHaveAttribute("aria-current", "page");
      expect(scope.getByRole("link", { name: "Collection" })).not.toHaveAttribute("aria-current");
    }
  });

  test("a deeper path under /collection keeps Collection current", () => {
    nav.pathname = "/collection/x";
    const { header, tabs } = renderShell();
    for (const scope of [header, tabs]) {
      expect(scope.getByRole("link", { name: "Collection" })).toHaveAttribute("aria-current", "page");
      expect(scope.getByRole("link", { name: "Map" })).not.toHaveAttribute("aria-current");
    }
  });

  test("/collectionx matches nothing", () => {
    nav.pathname = "/collectionx";
    const { header, tabs } = renderShell();
    for (const scope of [header, tabs]) {
      expect(scope.getByRole("link", { name: "Map" })).not.toHaveAttribute("aria-current");
      expect(scope.getByRole("link", { name: "Collection" })).not.toHaveAttribute("aria-current");
    }
  });

  test("the brand link is a 44px touch target", () => {
    render(<AppHeader />);
    expect(screen.getByRole("link", { name: "NATIONAL PARKS COLLECTOR" })).toHaveClass("min-h-11");
  });

  test("the Appearance menu offers Light, Dark and System; choosing Dark sets the theme", async () => {
    const user = userEvent.setup();
    render(<AppHeader />);
    await user.click(screen.getByRole("button", { name: "Appearance" }));
    expect(await screen.findByRole("menuitemradio", { name: "Light" })).toBeInTheDocument();
    expect(screen.getByRole("menuitemradio", { name: "System" })).toBeInTheDocument();
    // Share has its own place in the nav.
    expect(screen.queryByRole("menuitem", { name: /share/i })).toBeNull();
    await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));
    expect(theme.setTheme).toHaveBeenCalledWith("dark");
  });

  test("robots disallow everything, but link previews may read shared pages and their pictures", () => {
    const rules = [robots().rules].flat();
    expect(rules[0]).toEqual({ userAgent: "*", disallow: "/" });
    expect(rules.slice(1)).toEqual([
      {
        userAgent: ["facebookexternalhit", "Twitterbot", "Slackbot-LinkExpanding", "Discordbot", "WhatsApp", "LinkedInBot", "TelegramBot"],
        allow: ["/c/", "/share"],
        disallow: "/",
      },
    ]);
  });

  test("the layout metadata opts out of indexing", () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
  });
});

describe("skip links", () => {
  afterEach(cleanup);

  test("the layout's first focusable link skips to the main content", () => {
    const html = renderToStaticMarkup(<RootLayout params={Promise.resolve({})}>x</RootLayout>);
    const skip = html.indexOf('href="#content"');
    expect(skip).toBeGreaterThan(-1);
    expect(html).toContain('id="content"');
    expect(skip).toBeLessThan(html.indexOf("<header"));
    expect(skip).toBeLessThan(html.indexOf("<main"));
  });
});
