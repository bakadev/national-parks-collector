import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { ParkSearch } from "@/components/map/park-search";
import { USMap } from "@/components/map/us-map";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionStore } from "@/lib/collection/types";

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
      <CelebrationProvider>
        <Harness />
      </CelebrationProvider>
    </CollectionProvider>,
  );
  return { user, store, ...view };
}

const PIN_LABEL = /National Park, (collected|not yet collected)$/;

describe("interactive map", () => {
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
  afterEach(cleanup);

  it("renders a pin button for each of the 63 parks", () => {
    setup();
    expect(screen.getAllByRole("button", { name: PIN_LABEL })).toHaveLength(63);
  });

  it("clicking the Zion pin opens its card, and Collect marks the pin collected", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Zion National Park, not yet collected" }));

    const card = await screen.findByRole("dialog", { name: "Zion National Park" });
    // Desktop: the card is the pin-anchored popover, not the drawer.
    expect(card).toHaveAttribute("data-slot", "popover-content");
    expect(document.querySelector('[data-slot="drawer-popup"]')).toBeNull();
    expect(within(card).getByText("Zion National Park")).toBeInTheDocument();
    await user.click(within(card).getByRole("button", { name: "Collect" }));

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
    expect(within(card).getByRole("button", { name: "Collect" })).toBeInTheDocument();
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

  it("fills Utah as state complete when all 5 Utah parks are collected", async () => {
    const { container } = setup(seeded(UTAH));
    const utah = container.querySelector('path[data-fips="49"]');
    await waitFor(() => expect(utah).toHaveAttribute("fill", "var(--state-complete)"));
    expect(container.querySelector('path[data-fips="08"]')).not.toHaveAttribute(
      "fill",
      "var(--state-complete)",
    );
  });

  it("on a phone the card opens in the drawer instead of a popover", async () => {
    setViewport(false);
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Zion National Park, not yet collected" }));

    const sheet = await screen.findByRole("dialog", { name: "Zion National Park" });
    expect(sheet).toHaveAttribute("data-slot", "drawer-popup");
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Collect" })).toBeInTheDocument();
  });
});
