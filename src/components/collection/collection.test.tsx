import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CollectionPage from "@/app/collection/page";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { groupParks, parseGroupBy, parseShow } from "@/components/collection/group-parks";
import { PatchGrid } from "@/components/collection/patch-grid";
import { SharedCollectionProvider } from "@/components/share/shared-collection-provider";
import * as visitsContext from "@/components/visits/visits-context";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionData } from "@/lib/collection/types";
import { wishlistData, wishlistStore } from "@/test/wishlist-store";

vi.mock("canvas-confetti", () => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  const confetti = Object.assign(vi.fn(), { create: vi.fn(() => fire) });
  return { default: confetti };
});

// The page's sign-up strip reads the account; these tests are about the collection.
const account = vi.hoisted(() => ({ status: "loading" as "loading" | "guest" | "signed-in" }));
vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => ({ status: account.status }) }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: vi.fn() }));

const { replace, query } = vi.hoisted(() => ({ replace: vi.fn(), query: { current: "" } }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/collection",
  // Follows the address, as Next's does, for the park window; the other tests set `query`.
  useSearchParams: () => {
    const search = useSyncExternalStore(
      (changed) => {
        window.addEventListener("popstate", changed);
        window.addEventListener("test:address", changed);
        return () => {
          window.removeEventListener("popstate", changed);
          window.removeEventListener("test:address", changed);
        };
      },
      () => window.location.search,
      () => "",
    );
    return new URLSearchParams(query.current || search);
  },
}));

function setViewport(desktop: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (q: string) => ({
      matches: desktop && q.includes("min-width: 768px"),
      media: q,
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
const dayOf = (i: number) => new Date(Date.UTC(2026, 0, i + 1, 12));

function mockData(slugs: string[]): CollectionData {
  return {
    version: 1,
    parks: Object.fromEntries(slugs.map((slug, i) => [slug, { collectedAt: dayOf(i).toISOString() }])),
  };
}

function renderPage(slugs: string[] = MOCK14) {
  const store = new LocalStorageStore(null);
  slugs.forEach((slug, i) => store.setCollected(slug, true, dayOf(i)));
  const user = userEvent.setup();
  render(
    <CollectionProvider store={store}>
      <CelebrationProvider>
        <CollectionPage />
      </CelebrationProvider>
    </CollectionProvider>,
  );
  return { user, store };
}

describe("groupParks", () => {
  it("recent: Want to go is its own section, newest first", () => {
    const at = (day: number) => ({ addedAt: new Date(Date.UTC(2026, 0, day)).toISOString() });
    const data = { ...mockData(["zion"]), wishlist: { acadia: at(1), yosemite: at(3), arches: at(2) } };
    const sections = groupParks(data, "recent", "wishlist");
    expect(sections.map((s) => [s.title, s.progress, s.parks.map((p) => p.slug)])).toEqual([
      ["Want to go, newest first", "3 parks", ["yosemite", "arches", "acadia"]],
    ]);
    expect(groupParks(mockData(["zion"]), "recent", "wishlist")).toEqual([]);
  });

  it("region/all: 8 sections with Southwest 5 of 12 and Pacific West 5 of 14", () => {
    const sections = groupParks(mockData(MOCK14), "region", "all");
    expect(sections).toHaveLength(8);
    expect(sections.find((s) => s.title === "Southwest")?.progress).toBe("5 of 12");
    expect(sections.find((s) => s.title === "Pacific West")?.progress).toBe("5 of 14");
  });

  it("region/collected omits Alaska, Midwest & Plains and Islands", () => {
    const sections = groupParks(mockData(MOCK14), "region", "collected");
    expect(sections).toHaveLength(5);
    const titles = sections.map((s) => s.title);
    expect(titles).not.toContain("Alaska");
    expect(titles).not.toContain("Midwest & Plains");
    expect(titles).not.toContain("Islands");
  });

  it("recent/all puts the newest park (zion) first", () => {
    expect(groupParks(mockData(MOCK14), "recent", "all")[0].parks[0].slug).toBe("zion");
  });
});

describe("groupParks edge cases", () => {
  it("recent/not returns only 'Not yet collected', A–Z", () => {
    const sections = groupParks(mockData(MOCK14), "recent", "not");
    expect(sections.map((s) => s.title)).toEqual(["Not yet collected"]);
    const names = sections[0].parks.map((p) => p.name);
    expect(names).toHaveLength(63 - 14);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
  });

  it("az/collected on an empty collection is []", () => {
    expect(groupParks(mockData([]), "az", "collected")).toEqual([]);
  });

  it("region/collected keeps the region's true totals in the progress", () => {
    const southwest = groupParks(mockData(MOCK14), "region", "collected").find((s) => s.title === "Southwest");
    expect(southwest?.progress).toBe("5 of 12");
    expect(southwest?.parks).toHaveLength(5);
  });

  it("orders parks by name within a region section", () => {
    for (const section of groupParks(mockData(MOCK14), "region", "all")) {
      const names = section.parks.map((p) => p.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    }
  });
});

describe("groupParks: the wishlist", () => {
  const data = wishlistData(["zion", "arches", "denali"], ["acadia"]);
  const slugs = (by: "az" | "region" | "recent") => groupParks(data, by, "wishlist").flatMap((s) => s.parks.map((p) => p.slug));

  it("keeps only listed parks in every grouping", () => {
    expect(slugs("az")).toEqual(["arches", "denali", "zion"]);
    expect(slugs("region").sort()).toEqual(["arches", "denali", "zion"]);
    expect(slugs("recent").sort()).toEqual(["arches", "denali", "zion"]);
  });
});

describe("parseGroupBy / parseShow", () => {
  it("accepts the valid values", () => {
    expect(["az", "region", "recent"].map(parseGroupBy)).toEqual(["az", "region", "recent"]);
    expect(["all", "collected", "not", "wishlist"].map((v) => parseShow(v, true))).toEqual(["all", "collected", "not", "wishlist"]);
  });

  it("falls back to the defaults for invalid or missing values", () => {
    expect(parseGroupBy("bogus")).toBe("az");
    expect(parseGroupBy(null)).toBe("az");
    expect(parseShow("nope", true)).toBe("all");
    expect(parseShow(null, true)).toBe("all");
    expect(parseShow("wishlist", false)).toBe("all");
  });
});

describe("collection page", () => {
  beforeEach(() => {
    setViewport(true);
    query.current = "";
    replace.mockClear();
  });
  afterEach(cleanup);

  it("clicking the Mighty 5 badge opens the detail with 4 of 5 collected and a Capitol Reef link", async () => {
    const { user } = renderPage();
    await user.click(screen.getByRole("button", { name: /^Mighty 5/ }));

    const detail = await screen.findByRole("dialog", { name: "Mighty 5" });
    expect(within(detail).getByText("4 of 5 collected")).toBeInTheDocument();
    expect(within(detail).getByRole("link", { name: /Capitol Reef/ })).toHaveAttribute("href", "/parks/capitol-reef");
  });

  it("clicking Collect under Capitol Reef shows the celebration", async () => {
    const { user } = renderPage();
    await user.click(screen.getByRole("button", { name: "Collect Capitol Reef" }));

    expect(await screen.findByRole("dialog", { name: "Capitol Reef National Park" })).toBeInTheDocument();
    expect(screen.getByText("Patch collected")).toBeInTheDocument();
  });
  it("collect toggle: name is 'Collect {name}' idle and contains the visible 'Collected' label once pressed", () => {
    renderPage();
    const idle = screen.getByRole("button", { name: "Collect Capitol Reef" });
    expect(idle).toHaveAttribute("aria-pressed", "false");
    expect(idle).not.toHaveAttribute("aria-label");

    const zion = screen.getByRole("button", { name: /Collected Zion/ });
    expect(zion).toHaveAttribute("aria-pressed", "true");
    expect(zion).toHaveTextContent("✓ Collected");
  });

  it("collecting a park turns its button into '✓ Collected {name}'", async () => {
    const { user } = renderPage();
    await user.click(screen.getByRole("button", { name: "Collect Capitol Reef" }));
    await screen.findByRole("dialog", { name: "Capitol Reef National Park" });
    await user.keyboard("{Escape}");
    const button = await screen.findByRole("button", { name: /Collected Capitol Reef/ });
    expect(button).toHaveAttribute("aria-pressed", "true");
  });

  it("an unlocked milestone's detail shows the unlock date", async () => {
    const { user } = renderPage();
    await user.click(screen.getByRole("button", { name: "10 parks, unlocked" }));
    const detail = await screen.findByRole("dialog", { name: "10 parks" });
    expect(within(detail).getByText("Unlocked Jan 10, 2026")).toBeInTheDocument();
  });

  it("a locked milestone button reads '{name}, {got} of {of} collected'", () => {
    renderPage();
    expect(screen.getByRole("button", { name: "Mighty 5, 4 of 5 collected" })).toBeInTheDocument();
  });

  describe("URL state", () => {
    it("Group by Region writes group=region with scroll: false", async () => {
      const { user } = renderPage();
      await user.click(screen.getByRole("button", { name: "Region" }));
      expect(replace).toHaveBeenCalledTimes(1);
      const [url, options] = replace.mock.calls[0];
      expect(url).toContain("group=region");
      expect(options).toEqual({ scroll: false });
    });

    it("Show Collected writes show=collected with scroll: false", async () => {
      const { user } = renderPage();
      await user.click(screen.getByRole("button", { name: "Collected" }));
      const [url, options] = replace.mock.calls[0];
      expect(url).toContain("show=collected");
      expect(options).toEqual({ scroll: false });
    });

    it("omits the defaults from the URL", async () => {
      query.current = "group=region&show=collected";
      const { user } = renderPage();
      await user.click(screen.getByRole("button", { name: "A–Z" }));
      expect(replace.mock.calls[0][0]).toBe("/collection?show=collected");
      await user.click(screen.getByRole("button", { name: /^All ?63$/ }));
      expect(replace.mock.calls[1][0]).toBe("/collection?group=region");
    });

    it("selecting A–Z / All when already selected does not navigate", async () => {
      const { user } = renderPage();
      await user.click(screen.getByRole("button", { name: "A–Z" }));
      await user.click(screen.getByRole("button", { name: /^All ?63$/ }));
      expect(replace).not.toHaveBeenCalled();
    });

    it("preserves other query params", async () => {
      query.current = "utm=abc&show=not";
      const { user } = renderPage();
      await user.click(screen.getByRole("button", { name: "Region" }));
      const url: string = replace.mock.calls[0][0];
      expect(url).toContain("utm=abc");
      expect(url).toContain("group=region");
      expect(url).toContain("show=not");
    });

    it("invalid values fall back to A–Z / All 63", () => {
      query.current = "group=bogus&show=nope";
      renderPage();
      expect(screen.getByRole("button", { name: "A–Z" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: /^All ?63$/ })).toHaveAttribute("aria-pressed", "true");
      expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    });

    it("?group=region renders region sections with their progress", () => {
      query.current = "group=region";
      renderPage();
      const southwest = screen.getByRole("heading", { level: 3, name: /Southwest/ });
      expect(southwest).toHaveTextContent("5 of 12");
      expect(screen.getByRole("heading", { level: 3, name: /Pacific West/ })).toHaveTextContent("5 of 14");
    });

    it("?show=collected on an empty collection shows the friendly empty message", () => {
      query.current = "show=collected";
      renderPage([]);
      expect(screen.getByText(/No patches yet/)).toBeInTheDocument();
    });
  });

  describe("phone", () => {
    it("opens the milestone detail in the drawer, with a Close control", async () => {
      setViewport(false);
      const { user } = renderPage();
      await user.click(screen.getByRole("button", { name: /^Mighty 5/ }));

      const detail = await screen.findByRole("dialog", { name: "Mighty 5" });
      expect(detail.closest('[data-slot="drawer-popup"]') ?? detail).toHaveAttribute("data-slot", "drawer-popup");
      expect(within(detail).getByText("4 of 5 collected")).toBeInTheDocument();
      expect(within(detail).getByRole("link", { name: /Capitol Reef/ })).toHaveAttribute("href", "/parks/capitol-reef");

      await user.click(within(detail).getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mighty 5" })).toBeNull());
    });
  });
});

describe("the Want to go filter", () => {
  const LISTED = wishlistData(["zion", "arches"]);
  const EMPTY = "Nothing here yet. Tap the bookmark on any park to save it.";
  const page = (store: ReturnType<typeof wishlistStore>["store"]) => (
    <CollectionProvider store={store}>
      <CelebrationProvider>
        <CollectionPage />
      </CelebrationProvider>
    </CollectionProvider>
  );
  const show = () => within(screen.getByRole("group", { name: "Show" }));
  const patches = () => within(screen.getByRole("region", { name: "Patches" })).queryAllByRole("link");

  beforeEach(() => {
    setViewport(true);
    replace.mockClear();
    query.current = "";
  });
  afterEach(() => {
    cleanup();
    account.status = "loading";
    query.current = "";
  });

  it("is offered only when signed in", async () => {
    account.status = "guest";
    const { store } = wishlistStore(LISTED);
    const { rerender } = render(page(store));
    expect(show().queryByRole("button", { name: "Want to go" })).toBeNull();
    account.status = "signed-in";
    rerender(page(store));
    await userEvent.click(show().getByRole("button", { name: "Want to go" }));
    expect(replace).toHaveBeenCalledWith("/collection?show=wishlist", { scroll: false });
  });

  it("signed in: shows only listed parks", () => {
    account.status = "signed-in";
    query.current = "show=wishlist";
    render(page(wishlistStore(LISTED).store));
    expect(show().getByRole("button", { name: "Want to go" })).toHaveAttribute("aria-pressed", "true");
    expect(patches().map((a) => a.getAttribute("href"))).toEqual(["/parks/arches", "/parks/zion"]);
  });

  it("falls back to All for a guest, and for someone who signs out while there", () => {
    account.status = "signed-in";
    query.current = "show=wishlist";
    const { store } = wishlistStore();
    const { rerender } = render(page(store));
    expect(screen.getByText(EMPTY)).toBeInTheDocument();
    account.status = "guest";
    rerender(page(store));
    expect(patches()).toHaveLength(63);
    expect(show().getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("holds the space while the session loads", () => {
    query.current = "show=wishlist";
    render(page(wishlistStore().store));
    expect(patches()).toHaveLength(0);
    expect(screen.queryByText(EMPTY)).toBeNull();
  });
});

describe("a collected patch opens its park's window", () => {
  // Next tells useSearchParams about these itself.
  const originals = { push: window.history.pushState, replace: window.history.replaceState };
  beforeEach(() => {
    account.status = "guest";
    query.current = "";
    originals.replace.call(window.history, null, "", "/collection?group=region");
    for (const name of ["pushState", "replaceState"] as const) {
      const real = name === "pushState" ? originals.push : originals.replace;
      window.history[name] = function (...args: Parameters<History["pushState"]>) {
        real.apply(this, args);
        window.dispatchEvent(new Event("test:address"));
      };
    }
  });
  afterEach(() => {
    cleanup();
    window.history.pushState = originals.push;
    window.history.replaceState = originals.replace;
    originals.replace.call(window.history, null, "", "/");
  });
  const patch = (name: string) => screen.getByRole("link", { name: new RegExp(`^${name}`) });

  it("at its own address, keeping the view, and Close goes back", async () => {
    const { user } = renderPage();
    expect(patch("Zion")).toHaveAttribute("href", "/collection?group=region&park=zion");
    await user.click(patch("Zion"));
    expect(window.location.search).toBe("?group=region&park=zion");
    expect(await screen.findByRole("dialog", { name: "Zion" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.search).toBe("?group=region");
    expect(patch("Zion")).toHaveFocus();
  });

  it("opened from its address, Close stays on the collection", async () => {
    originals.replace.call(window.history, null, "", "/collection?park=zion&group=region");
    const back = vi.spyOn(window.history, "back");
    const { user } = renderPage();
    await user.click(await screen.findByRole("button", { name: "Close" }));
    await waitFor(() => expect(window.location.search).toBe("?group=region"));
    expect(back).not.toHaveBeenCalled();
    back.mockRestore();
  });

  it("Back asks before losing a visit being written, and leaves once told to", async () => {
    vi.spyOn(visitsContext, "useVisits").mockReturnValue({
      state: "ready", shown: false, visitsFor: () => [], add: vi.fn(), update: vi.fn(), remove: vi.fn(), reload: vi.fn(),
    });
    const { user } = renderPage();
    const goBack = () => act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 50));
    });
    await user.click(patch("Zion"));
    await user.click(await screen.findByRole("button", { name: "Add a visit" }));
    // Nothing typed yet: Back just closes it.
    await goBack();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(patch("Zion"));
    await user.click(await screen.findByRole("button", { name: "Add a visit" }));
    await user.type(screen.getByLabelText("Note (optional)"), "Long story");
    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(true);
    for (let i = 0; i < 2; i++) {
      await goBack();
      expect(await screen.findByRole("dialog", { name: "Discard this visit?" })).toBeInTheDocument();
      expect(window.location.search).toBe("?group=region&park=zion");
      if (i === 0) await user.click(screen.getByRole("button", { name: "Keep writing" }));
      expect(screen.getByLabelText("Note (optional)")).toHaveValue("Long story");
    }
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.search).toBe("?group=region");
    const after = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it("while one not yet collected still goes to its page", () => {
    renderPage();
    expect(patch("Biscayne")).toHaveAttribute("href", "/parks/biscayne");
  });

  it("removing the park leaves no window waiting for it to be collected again", async () => {
    const { user, store } = renderPage();
    await user.click(patch("Zion"));
    await user.click(await screen.findByRole("button", { name: "Remove from collection" }));
    await waitFor(() => expect(store.getSnapshot().parks).not.toHaveProperty("zion"));
    expect(window.location.search).toBe("?group=region");
    act(() => store.setCollected("zion", true));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("visit counts on patches", () => {
  afterEach(cleanup);
  const counts = (count: number) => ({
    state: "ready" as const,
    visitsFor: (slug: string) =>
      slug === "zion" ? Array.from({ length: count }, (_, i) => ({ id: `${i}`, year: 2020, month: null, day: null, note: "", public: false })) : [],
    add: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    reload: vi.fn(),
    shown: false,
  });

  it.each([[3, "Zion 3 visits"], [1, "Zion 1 visit"], [0, "Zion"]])("%i", (count, name) => {
    const spy = vi.spyOn(visitsContext, "useVisits").mockReturnValue(counts(count));
    renderPage();
    expect(screen.getByRole("link", { name })).toBeInTheDocument();
    expect(screen.queryAllByText(/^\d+ visits?$/)).toHaveLength(count > 0 ? 1 : 0);
    spy.mockRestore();
  });

  it("never on someone's shared collection", () => {
    const spy = vi.spyOn(visitsContext, "useVisits").mockReturnValue(counts(3));
    render(
      <SharedCollectionProvider slugs={["zion"]}>
        <PatchGrid group="az" show="all" />
      </SharedCollectionProvider>,
    );
    expect(screen.getByRole("link", { name: "Zion" })).toHaveAttribute("href", "/parks/zion");
    expect(screen.queryByText(/visit/)).toBeNull();
    spy.mockRestore();
  });
});

describe("the note on how to add visits", () => {
  const HOW = "Open any collected patch to add your visits and private notes.";
  const GUEST = "With a free account, open any collected patch to add your visits and private notes.";
  beforeEach(() => {
    account.status = "signed-in";
    query.current = "";
  });
  afterEach(cleanup);
  const page = (slugs: string[]) => {
    const store = new LocalStorageStore(null);
    slugs.forEach((slug) => store.setCollected(slug, true));
    render(
      <CollectionProvider store={store}>
        <CelebrationProvider>
          <CollectionPage />
        </CelebrationProvider>
      </CollectionProvider>,
    );
  };

  it("shows once there is a patch to open", () => {
    page([]);
    expect(screen.queryByText(HOW)).toBeNull();
    cleanup();
    page(["zion"]);
    expect(screen.getByText(HOW)).toBeInTheDocument();
  });

  it("holds its place unseen until it knows who is looking", () => {
    account.status = "loading";
    page(["zion"]);
    expect(screen.getByText(HOW)).not.toBeVisible();
    cleanup();
    account.status = "signed-in";
    page(["zion"]);
    expect(screen.getByText(HOW)).toBeVisible();
  });

  it("tells a guest it takes an account", () => {
    account.status = "guest";
    page(["zion"]);
    expect(screen.getByText(GUEST)).toBeInTheDocument();
  });

  it.each([["not", 0], ["wishlist", 0], ["collected", 1]])("goes with the patches shown (%s)", (show, shown) => {
    query.current = `show=${show}`;
    page(["zion"]);
    expect(screen.queryAllByText(HOW)).toHaveLength(shown);
  });
});
