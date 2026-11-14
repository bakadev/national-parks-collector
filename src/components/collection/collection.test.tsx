import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CollectionPage from "@/app/collection/page";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { groupParks } from "@/components/collection/group-parks";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionData } from "@/lib/collection/types";

vi.mock("canvas-confetti", () => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  const confetti = Object.assign(vi.fn(), { create: vi.fn(() => fire) });
  return { default: confetti };
});

const { replace, query } = vi.hoisted(() => ({ replace: vi.fn(), query: { current: "" } }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/collection",
  useSearchParams: () => new URLSearchParams(query.current),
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
});
