import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { ParkSearch } from "@/components/map/park-search";
import { MapLegend } from "@/components/map/map-legend";
import { USMap } from "@/components/map/us-map";
import { WishlistProvider } from "@/components/wishlist/wishlist-context";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionStore } from "@/lib/collection/types";
import { wishlistData, wishlistStore } from "@/test/wishlist-store";

const account = vi.hoisted(() => ({ status: "guest" as "loading" | "guest" | "signed-in" }));
vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => ({ status: account.status }) }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: vi.fn() }));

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

const UTAH = ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"];
const ALASKA = [
  "denali",
  "gates-of-the-arctic",
  "glacier-bay",
  "katmai",
  "kenai-fjords",
  "kobuk-valley",
  "lake-clark",
  "wrangell-st-elias",
];

function seeded(slugs: string[] = []): CollectionStore {
  const store = new LocalStorageStore(null);
  slugs.forEach((slug) => store.setCollected(slug, true));
  return store;
}

/** The home page wiring: search picks open the map's park card. */
function Harness() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <ParkSearch onPick={setSelected} />
      <USMap selected={selected} onSelectedChange={setSelected} />
    </>
  );
}

function setup(store: CollectionStore = seeded()) {
  const user = userEvent.setup();
  const view = render(
    <CollectionProvider store={store}>
      <WishlistProvider>
        <CelebrationProvider>
          <Harness />
        </CelebrationProvider>
      </WishlistProvider>
    </CollectionProvider>,
  );
  return { user, store, ...view };
}

/** The map's own markup (the search box above it has an input placeholder). */
const mapHtml = () => screen.getByRole("group", { name: "Map of the 63 national parks" }).innerHTML;

const PIN_LABEL = /National Park( of American Samoa)?, (collected|not yet collected)$/;

describe("interactive map", () => {
  beforeEach(() => {
    account.status = "guest";
    setViewport(true);
    // jsdom gaps used by cmdk.
    Element.prototype.scrollIntoView ??= () => {};
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });
  afterEach(cleanup);

  it("renders a pin button for each of the 63 parks", () => {
    setup();
    expect(screen.getAllByRole("button", { name: PIN_LABEL })).toHaveLength(63);
  });

  it("uses the official name for American Samoa", () => {
    setup();
    expect(screen.getByRole("button", { name: "National Park of American Samoa, not yet collected" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /American Samoa National Park/ })).toBeNull();
  });

  it("clicking the Zion pin opens its card, and Collect marks the pin collected", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Zion National Park, not yet collected" }));

    const card = await screen.findByRole("dialog", { name: "Zion National Park" });
    // Desktop: the card is the pin-anchored popover, not the drawer.
    expect(card).toHaveAttribute("data-slot", "popover-content");
    expect(document.querySelector('[data-slot="drawer-popup"]')).toBeNull();
    expect(within(card).getByText("Zion National Park")).toBeInTheDocument();
    await user.click(within(card).getByRole("button", { name: "Collect Zion" }));

    // The card closes and the celebration has the stage to itself.
    expect(await screen.findByRole("heading", { level: 2, name: "Zion National Park" })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[data-slot="popover-content"]')).toBeNull());
    expect(screen.getAllByRole("dialog")).toHaveLength(1);

    // The celebration dialog is modal, so the map behind it is hidden from the a11y tree.
    expect(
      await screen.findByRole("button", { name: "Zion National Park, collected", hidden: true }),
    ).toBeInTheDocument();
  });

  it("search: typing utah lists the 5 Utah parks, picking Arches opens its card", async () => {
    const { user } = setup();
    await user.type(screen.getByRole("combobox", { name: "Find a park" }), "utah");
    expect(screen.getAllByRole("option")).toHaveLength(5);

    await user.click(screen.getByRole("option", { name: /Arches/ }));
    const card = await screen.findByRole("dialog", { name: "Arches National Park" });
    expect(within(card).getByRole("button", { name: "Collect Arches" })).toBeInTheDocument();
  });

  it("search ignores case, diacritics and punctuation", async () => {
    const { user } = setup();
    const input = screen.getByRole("combobox", { name: "Find a park" });

    await user.type(input, "haleakala");
    expect(screen.getByRole("option", { name: /Haleakalā/ })).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "HAWAII");
    const names = screen.getAllByRole("option").map((o) => o.textContent);
    expect(names).toHaveLength(2);
    expect(names.join(" ")).toMatch(/Hawaiʻi Volcanoes/);

    await user.clear(input);
    await user.type(input, "wrangell st elias");
    expect(screen.getByRole("option", { name: /Wrangell–St\. Elias/ })).toBeInTheDocument();
  });

  it("search ignores the words national and park", async () => {
    const { user } = setup();
    const input = screen.getByRole("combobox", { name: "Find a park" });

    await user.type(input, "zion national park");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: /Zion/ })).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "National Parks");
    expect(screen.getAllByRole("option")).toHaveLength(63);
  });

  it("fills Utah with its first-collected park's art (Arches) when all 5 Utah parks are collected", async () => {
    const { container } = setup(seeded(UTAH));
    const utah = container.querySelector('path[data-fips="49"]');
    await waitFor(() => expect(utah).toHaveAttribute("data-fill", "art"));
    const images = container.querySelectorAll(`[data-art-fips="49"] image`);
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image.getAttribute("href")).toMatch(/\/patches\/arches\.webp$/);
    // Colorado isn't complete: plain land, no fill treatment.
    const colorado = container.querySelector('path[data-fips="08"]');
    expect(colorado).not.toHaveAttribute("data-fill");
    expect(colorado).toHaveAttribute("fill", "var(--map-land)");
    expect(mapHtml()).not.toMatch(/placeholder/);
  });

  it("gives Maine (small) Acadia's art and keeps its star badge", async () => {
    const { container } = setup(seeded(["acadia"]));
    const maine = container.querySelector('path[data-fips="23"]');
    await waitFor(() => expect(maine).toHaveAttribute("data-fill", "art"));
    const images = container.querySelectorAll('[data-art-fips="23"] image');
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image.getAttribute("href")).toMatch(/\/patches\/acadia\.webp$/);
    expect(container.querySelector('[data-badge-fips="23"]')).not.toBeNull();
    expect(mapHtml()).not.toMatch(/placeholder/);
  });

  it("gives Alaska's inset art (Denali, collected first) and keeps its star badge", async () => {
    const { container } = setup(seeded(ALASKA));
    const alaska = container.querySelector('path[data-fips="02"]');
    await waitFor(() => expect(alaska).toHaveAttribute("data-fill", "art"));
    const images = container.querySelectorAll('[data-art-fips="02"] image');
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) expect(image.getAttribute("href")).toMatch(/\/patches\/denali\.webp$/);
    expect(container.querySelector('[data-badge-fips="02"]')).not.toBeNull();
  });

  it("gives Hawaiʻi art with no badge, since none fits clear of its pins", async () => {
    const { container } = setup(seeded(["haleakala", "hawaii-volcanoes"]));
    const hawaii = container.querySelector('path[data-fips="15"]');
    await waitFor(() => expect(hawaii).toHaveAttribute("data-fill", "art"));
    expect(container.querySelector('[data-art-fips="15"] image')).not.toBeNull();
    expect(container.querySelector('[data-badge-fips="15"]')).toBeNull();
  });

  it("never badges a large lower-48 state with art (Utah)", async () => {
    const { container } = setup(seeded(UTAH));
    await waitFor(() => expect(container.querySelector('path[data-fips="49"]')).toHaveAttribute("data-fill", "art"));
    expect(container.querySelector('[data-badge-fips="49"]')).toBeNull();
  });

  it("server-renders no complete states (fills appear after hydration)", () => {
    const html = renderToString(
      <CollectionProvider store={seeded(UTAH)}>
        <USMap />
      </CollectionProvider>,
    );
    expect(html).toContain('data-fips="49"');
    expect(html).not.toContain("data-fill");
    expect(html).not.toContain("<image");
  });

  it("uses SVG ids unique to each map instance", async () => {
    const store = seeded(["acadia"]);
    const { container } = render(
      <CollectionProvider store={store}>
        <USMap />
        <USMap />
      </CollectionProvider>,
    );
    await waitFor(() => expect(container.querySelectorAll('path[data-fill="art"]')).toHaveLength(2));
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("on a phone the card opens in the drawer instead of a popover", async () => {
    setViewport(false);
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Zion National Park, not yet collected" }));

    const sheet = await screen.findByRole("dialog", { name: "Zion National Park" });
    expect(sheet).toHaveAttribute("data-slot", "drawer-popup");
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Collect Zion" })).toBeInTheDocument();
  });

  it("the phone sheet has a Close button that dismisses it", async () => {
    setViewport(false);
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Zion National Park, not yet collected" }));
    const sheet = await screen.findByRole("dialog", { name: "Zion National Park" });
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Zion National Park" })).toBeNull());
  });
});

describe("the park card's Want to go button", () => {
  beforeEach(() => setViewport(true));
  afterEach(cleanup);

  const openZion = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole("button", { name: "Zion National Park, not yet collected" }));
    return screen.findByRole("dialog", { name: "Zion National Park" });
  };

  it("signed in: adds the park and leaves the card open", async () => {
    account.status = "signed-in";
    const { store, calls } = wishlistStore();
    const { user } = setup(store);
    const card = await openZion(user);
    await user.click(within(card).getByRole("button", { name: "Want to go Zion" }));
    expect(calls).toEqual([["zion", true]]);
    expect(within(card).getByRole("button", { name: "Want to go Zion" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it.each([true, false])("guest (desktop: %s): the card gives way to the sign-up prompt", async (desktop) => {
    setViewport(desktop);
    account.status = "guest";
    const { user } = setup();
    const card = await openZion(user);
    await user.click(within(card).getByRole("button", { name: "Want to go Zion" }));
    expect(await screen.findByRole("dialog", { name: "Save Zion for later" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Zion National Park" })).toBeNull());
  });

  it.each([true, false])("sits in one row (desktop: %s): Collect, Want to go, then the park page", async (desktop) => {
    setViewport(desktop);
    const { user } = setup();
    const card = await openZion(user);
    const collect = within(card).getByRole("button", { name: "Collect Zion" });
    const bookmark = within(card).getByRole("button", { name: "Want to go Zion" });
    const link = within(card).getByRole("link", { name: "View Zion park page" });
    expect(link).toHaveAttribute("href", "/parks/zion");
    expect([...collect.parentElement!.children]).toEqual([collect, bookmark, link]);
  });

  it("while the session loads: the card closes, so a late prompt never stacks on it", async () => {
    account.status = "loading";
    const { user } = setup();
    const card = await openZion(user);
    await user.click(within(card).getByRole("button", { name: "Want to go Zion" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("want-to-go pins", () => {
  beforeEach(() => setViewport(true));
  afterEach(cleanup);
  const dot = (name: string) => screen.getByRole("button", { name }).querySelector("span")!;

  it("names the three states and draws each differently", () => {
    account.status = "signed-in";
    setup(wishlistStore(wishlistData(["zion"], ["arches"])).store);
    const want = dot("Zion National Park, want to go");
    const got = dot("Arches National Park, collected");
    const not = dot("Acadia National Park, not yet collected");
    expect(want).toHaveClass("border-sunset", "bg-(--map-pin)");
    expect(got).toHaveClass("border-sunset", "bg-sunset");
    expect(not).toHaveClass("border-(--map-pin-stroke)", "bg-(--map-pin)");
  });

  it("never counts toward completing a state", () => {
    account.status = "signed-in";
    // Every Utah park is on the list and none is collected.
    const { container } = setup(wishlistStore(wishlistData(UTAH)).store);
    expect(container.querySelector('path[data-fips="49"]')).not.toHaveAttribute("data-fill");
  });
});

describe("map legend", () => {
  afterEach(cleanup);

  it("explains both state-complete treatments", () => {
    render(<MapLegend />);
    expect(screen.getByText("Collected")).toBeInTheDocument();
    expect(screen.getByText("Not yet")).toBeInTheDocument();
    expect(screen.getByText("State complete")).toBeInTheDocument();
    expect(screen.getByText("with park art")).toBeInTheDocument();
  });

  const items = () => screen.getAllByRole("listitem").map((li) => li.textContent);

  it("puts Want to go between Collected and Not yet", () => {
    render(<MapLegend />);
    expect(items()).toEqual(["Collected", "Want to go", "Not yet", "State complete", "with park art"]);
  });

  it("leaves Want to go out for a shared collection", () => {
    render(<MapLegend wishlist={false} />);
    expect(items()).toEqual(["Collected", "Not yet", "State complete", "with park art"]);
  });
});
