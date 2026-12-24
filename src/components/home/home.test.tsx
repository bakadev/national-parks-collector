import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { HomeMap } from "@/components/home/home-map";
import { NextMilestone } from "@/components/home/next-milestone";
import { PARKS } from "@/data/parks";
import { HomeHero } from "@/components/home/home-hero";
import { pickNextMilestone } from "@/components/home/next-milestone";
import { RecentlyCollected } from "@/components/home/recently-collected";
import { WishlistSection } from "@/components/home/wishlist-section";
import Home from "@/app/page";
import { WishlistProvider } from "@/components/wishlist/wishlist-context";
import { MILESTONES } from "@/lib/milestones";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionData } from "@/lib/collection/types";
import { wishlistData, wishlistStore } from "@/test/wishlist-store";

const account = vi.hoisted(() => ({ status: "guest" as string }));
vi.mock("@/components/session-collection-provider", () => ({
  useAccount: () => ({ status: account.status, user: null, signOut: vi.fn(), refreshUser: vi.fn() }),
}));
const signInWithGoogle = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle }));

vi.mock("canvas-confetti", () => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  const confetti = Object.assign(vi.fn(), { create: vi.fn(() => fire) });
  return { default: confetti };
});

function setViewport(desktop: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: desktop && query.includes("min-width: 768px"),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

const MOCK14 = [
  "acadia",
  "shenandoah",
  "great-smoky-mountains",
  "rocky-mountain",
  "death-valley",
  "joshua-tree",
  "kings-canyon",
  "sequoia",
  "yosemite",
  "grand-canyon",
  "canyonlands",
  "arches",
  "bryce-canyon",
  "zion",
];

/** Day 1..n in list order, so the last slug is the newest. */
const dayOf = (i: number) => new Date(Date.UTC(2026, 0, i + 1));

function mockData(slugs: string[]): CollectionData {
  return {
    version: 1,
    parks: Object.fromEntries(slugs.map((slug, i) => [slug, { collectedAt: dayOf(i).toISOString() }])),
  };
}

function seeded(slugs: string[]) {
  const store = new LocalStorageStore(null);
  slugs.forEach((slug, i) => store.setCollected(slug, true, dayOf(i)));
  return store;
}

function renderWith(ui: React.ReactNode, slugs: string[] = []) {
  return render(<CollectionProvider store={seeded(slugs)}>{ui}</CollectionProvider>);
}

afterEach(cleanup);

const ALL = PARKS.map((p) => p.slug);

describe("pickNextMilestone", () => {
  it("picks Mighty 5 for MOCK14", () => {
    expect(pickNextMilestone(mockData(MOCK14))?.id).toBe("m5");
  });

  it("picks First park for an empty collection", () => {
    expect(pickNextMilestone(mockData([]))?.id).toBe("first");
  });

  it("is null when all 63 parks are collected", () => {
    expect(ALL).toHaveLength(63);
    expect(pickNextMilestone(mockData(ALL))).toBeNull();
  });

  it("resolves a tie to the earlier milestone in MILESTONES order", () => {
    // 10 parks incl. 2 of Utah's Mighty 5 (arches, zion): "25 parks" is 10/25 and
    // "Mighty 5" is 2/5, both 0.4. "25 parks" (q) comes first in MILESTONES.
    const slugs = [...MOCK14.slice(0, 8), "arches", "zion"];
    expect(pickNextMilestone(mockData(slugs))?.id).toBe("q");
    expect(MILESTONES.findIndex((m) => m.id === "q")).toBeLessThan(MILESTONES.findIndex((m) => m.id === "m5"));
  });
});

describe("NextMilestone", () => {
  it("shows a set rule's name, progress and first remaining park", () => {
    renderWith(<NextMilestone />, MOCK14);
    const link = screen.getByRole("link");
    expect(within(link).getByText("Mighty 5 · 4 of 5")).toBeInTheDocument();
    expect(within(link).getByText("Capitol Reef to go")).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/collection");
  });

  it("names the park when exactly one remains in a set", () => {
    renderWith(<NextMilestone />, ["arches", "bryce-canyon", "canyonlands", "capitol-reef"]);
    expect(screen.getByText("Zion to go")).toBeInTheDocument();
  });

  it("says how many more when two parks remain in a set", () => {
    renderWith(<NextMilestone />, ["arches", "bryce-canyon", "canyonlands"]);
    expect(screen.getByText("Mighty 5 · 3 of 5")).toBeInTheDocument();
    expect(screen.getByText("Capitol Reef + 1 more to go")).toBeInTheDocument();
  });

  it("says how many more when four parks remain in a set", () => {
    renderWith(<NextMilestone />, ["zion"]);
    expect(screen.getByText("Mighty 5 · 1 of 5")).toBeInTheDocument();
    expect(screen.getByText("Arches + 3 more to go")).toBeInTheDocument();
  });

  it("shows a count rule as parks to go", () => {
    renderWith(<NextMilestone />, MOCK14.slice(0, 5));
    expect(screen.getByText("5 parks to go")).toBeInTheDocument();
    expect(screen.getByText("10 parks · 5 of 10")).toBeInTheDocument();
  });

  it("uses the singular for one park to go", () => {
    renderWith(<NextMilestone />, ALL.slice(0, 24));
    expect(screen.getByText("25 parks · 24 of 25")).toBeInTheDocument();
    expect(screen.getByText("1 park to go")).toBeInTheDocument();
  });

  it("says all milestones are unlocked when there is nothing left", () => {
    renderWith(<NextMilestone />, ALL);
    expect(screen.getByText("All milestones unlocked")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

/** The stat tile a label belongs to. */
function statFor(label: string) {
  const tile = screen.getByText(label).closest("div");
  if (!tile) throw new Error(`no stat for ${label}`);
  return within(tile);
}

describe("HomeHero", () => {
  it("shows parks and states counts for MOCK14, each in its own stat", () => {
    renderWith(<HomeHero />, MOCK14);
    const parks = statFor("parks collected");
    expect(parks.getByText("14")).toBeInTheDocument();
    expect(parks.getByText("/ 63")).toBeInTheDocument();
    const states = statFor("states completed");
    expect(states.getByText("4")).toBeInTheDocument();
    expect(states.getByText("/ 32")).toBeInTheDocument();
  });

  it("renders the empty state used by the server render", () => {
    renderWith(<HomeHero />);
    const parks = statFor("parks collected");
    expect(parks.getByText("0")).toBeInTheDocument();
    expect(parks.getByText("/ 63")).toBeInTheDocument();
    const states = statFor("states completed");
    expect(states.getByText("0")).toBeInTheDocument();
    expect(states.getByText("/ 32")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });

  it("puts the sign-up strip after the art and before the stats, for guests", async () => {
    account.status = "guest";
    sessionStorage.clear();
    renderWith(<HomeHero />);
    const hero = screen.getByRole("region", { name: "Your collection" });
    const strip = await within(hero).findByRole("region", { name: "Save your collection" });
    const art = hero.querySelector("img")!;
    const stat = screen.getByText("parks collected");
    expect(art.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(strip.compareDocumentPosition(stat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows no strip when signed in", () => {
    account.status = "signed-in";
    sessionStorage.clear();
    renderWith(<HomeHero />);
    expect(screen.queryByRole("region", { name: "Save your collection" })).not.toBeInTheDocument();
    account.status = "guest";
  });

  it("has an accessible progress bar", () => {
    renderWith(<HomeHero />, MOCK14);
    const bar = screen.getByRole("progressbar", { name: "Parks collected" });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "63");
    expect(bar).toHaveAttribute("aria-valuenow", "14");
  });
});

describe("RecentlyCollected", () => {
  const list = () => within(screen.getByRole("list", { name: "Recently collected" }));

  it("puts the newest park (zion) first", () => {
    renderWith(<RecentlyCollected />, MOCK14);
    expect(list().getAllByRole("link")[0]).toHaveAttribute("href", "/parks/zion");
  });

  it("shows at most 8 patches, newest first, each linking to its park", () => {
    renderWith(<RecentlyCollected />, MOCK14);
    const hrefs = list()
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(MOCK14.slice(-8).reverse().map((slug) => `/parks/${slug}`));
  });

  it("links to the full collection", () => {
    renderWith(<RecentlyCollected />, MOCK14);
    expect(screen.getByRole("link", { name: "See all patches →" })).toHaveAttribute("href", "/collection");
  });

  it("breaks equal timestamps by slug", () => {
    const same = new Date(Date.UTC(2026, 5, 1));
    const store = new LocalStorageStore(null);
    for (const slug of ["zion", "arches", "yosemite"]) store.setCollected(slug, true, same);
    render(
      <CollectionProvider store={store}>
        <RecentlyCollected />
      </CollectionProvider>,
    );
    expect(
      list()
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(["/parks/arches", "/parks/yosemite", "/parks/zion"]);
  });

  it("shows the empty state for an empty collection", () => {
    renderWith(<RecentlyCollected />);
    expect(screen.getByText("Collect your first park from the map or search.")).toBeInTheDocument();
  });
});

describe("WishlistSection", () => {
  const nine = ["acadia", "arches", "badlands", "big-bend", "denali", "glacier", "katmai", "olympic", "zion"];
  const EMPTY = "Tap the bookmark on any park to save it here.";
  const TEASER = "Keep a list of the parks you want to visit next.";

  function renderSection(status: string, data?: CollectionData) {
    account.status = status;
    render(
      <CollectionProvider store={wishlistStore(data).store}>
        <WishlistSection />
      </CollectionProvider>,
    );
    return screen.getByRole("region", { name: "Want to go" });
  }
  beforeEach(() => signInWithGoogle.mockClear());
  afterEach(() => {
    account.status = "guest";
  });

  it("signed in: shows the newest 8 as uncollected patches linking to their parks", () => {
    const section = renderSection("signed-in", wishlistData(nine));
    const links = within(within(section).getByRole("list")).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(nine.slice(1).reverse().map((s) => `/parks/${s}`));
    expect(section.querySelectorAll('[aria-label$="patch, not yet collected"]')).toHaveLength(8);
    expect(within(section).getByRole("link", { name: "See all →" })).toHaveAttribute("href", "/collection?show=wishlist");
  });

  it("signed in with nothing listed: says how to add a park", () => {
    const section = renderSection("signed-in");
    expect(within(section).getByText(EMPTY)).toBeInTheDocument();
    expect(within(section).queryByRole("button")).toBeNull();
    expect(within(section).queryByRole("link", { name: "See all →" })).toBeNull();
  });

  it("guest: invites them to sign up", async () => {
    const section = renderSection("guest");
    expect(within(section).getByText(TEASER)).toBeInTheDocument();
    expect(within(section).queryByRole("link")).toBeNull();
    await userEvent.click(within(section).getByRole("button", { name: "Sign up free" }));
    expect(signInWithGoogle).toHaveBeenCalledOnce();
  });

  it("while the session loads: holds the space without guessing a message", () => {
    const section = renderSection("loading");
    expect(within(section).queryByText(EMPTY)).toBeNull();
    expect(within(section).queryByText(TEASER)).toBeNull();
    expect(within(section).queryByRole("button")).toBeNull();
    expect(section.querySelector(".min-h-\\[172px\\]")).not.toBeNull();
  });

  it("comes after Recently collected on the home page", () => {
    setViewport(true);
    render(
      <CollectionProvider store={seeded([])}>
        <WishlistProvider>
          <CelebrationProvider>
            <Home />
          </CelebrationProvider>
        </WishlistProvider>
      </CollectionProvider>,
    );
    const recent = screen.getByRole("region", { name: "Recently collected" });
    const wishlist = screen.getByRole("region", { name: "Want to go" });
    expect(recent.compareDocumentPosition(wishlist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("HomeMap", () => {
  beforeEach(() => {
    setViewport(true);
    // jsdom gaps used by cmdk.
    Element.prototype.scrollIntoView ??= () => {};
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  it("picking a park in the search opens its card on the map", async () => {
    const user = userEvent.setup();
    render(
      <CollectionProvider store={seeded([])}>
        <WishlistProvider>
          <CelebrationProvider>
            <HomeMap />
          </CelebrationProvider>
        </WishlistProvider>
      </CollectionProvider>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.type(screen.getByRole("combobox", { name: "Find a park" }), "arches");
    await user.click(screen.getByRole("option", { name: /Arches/ }));
    const card = await screen.findByRole("dialog", { name: "Arches National Park" });
    expect(within(card).getByRole("button", { name: "Collect Arches" })).toBeInTheDocument();
  });
});

describe("home skip link", () => {
  afterEach(cleanup);

  it("Skip the map comes before the map and targets the Recently collected section", () => {
    setViewport(true);
    const { container } = render(
      <CollectionProvider store={new LocalStorageStore(null)}>
        <WishlistProvider>
          <CelebrationProvider>
            <HomeMap />
            <RecentlyCollected />
          </CelebrationProvider>
        </WishlistProvider>
      </CollectionProvider>,
    );
    const skip = screen.getByRole("link", { name: "Skip the map" });
    expect(skip).toHaveAttribute("href", "#recently-collected");
    expect(container.querySelector("#recently-collected")).toBe(screen.getByRole("region", { name: "Recently collected" }));
    const focusable = container.querySelectorAll("a[href], button, input");
    expect(focusable[0]).toBe(skip);
  });
});
