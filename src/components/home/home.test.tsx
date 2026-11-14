import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HomeHero } from "@/components/home/home-hero";
import { pickNextMilestone } from "@/components/home/next-milestone";
import { RecentlyCollected } from "@/components/home/recently-collected";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionData } from "@/lib/collection/types";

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

describe("pickNextMilestone", () => {
  it("picks Mighty 5 for MOCK14", () => {
    expect(pickNextMilestone(mockData(MOCK14))?.id).toBe("m5");
  });

  it("picks First park for an empty collection", () => {
    expect(pickNextMilestone(mockData([]))?.id).toBe("first");
  });
});

describe("HomeHero", () => {
  it("shows parks and states counts for MOCK14", () => {
    renderWith(<HomeHero />, MOCK14);
    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.getByText("/ 63")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("/ 32")).toBeInTheDocument();
  });
});

describe("RecentlyCollected", () => {
  it("puts the newest park (zion) first", () => {
    renderWith(<RecentlyCollected />, MOCK14);
    const links = within(screen.getByRole("list", { name: "Recently collected" })).getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/parks/zion");
  });

  it("shows the empty state for an empty collection", () => {
    renderWith(<RecentlyCollected />);
    expect(screen.getByText("Collect your first park from the map or search.")).toBeInTheDocument();
  });
});
