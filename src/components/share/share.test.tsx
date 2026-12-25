import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { SharedCollectionView } from "@/components/share/shared-collection-view";
import { wishlistData, wishlistStore } from "@/test/wishlist-store";
import { WishlistProvider } from "@/components/wishlist/wishlist-context";
import { CollectionHeading } from "@/components/collection/collection-heading";
import { PatchGrid } from "@/components/collection/patch-grid";
import { ParkCardContent } from "@/components/map/park-card";
import { SharedCollectionProvider } from "@/components/share/shared-collection-provider";
import { SharedMilestones } from "@/components/share/shared-milestones";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import { STORAGE_KEY } from "@/lib/collection/local-storage-store";
import { orderedCollection } from "@/lib/share";

vi.mock("canvas-confetti", () => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  return { default: Object.assign(vi.fn(), { create: vi.fn(() => fire) }) };
});

const account = vi.hoisted(() => ({ value: { status: "guest", user: null } as { status: string; user: unknown } }));
vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => account.value }));

const UTAH = ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"];

function seed(slugs: string[]) {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ version: 1, parks: Object.fromEntries(slugs.map((s) => [s, { collectedAt: "2026-01-01T00:00:00.000Z" }])) }),
  );
}

/** The visitor's own app shell, as in the root layout. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <CollectionProvider store={new LocalStorageStore()}>
      <WishlistProvider>
        <CelebrationProvider>{children}</CelebrationProvider>
      </WishlistProvider>
    </CollectionProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  account.value = { status: "guest", user: null };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("shared collection (view-only)", () => {
  it("never mentions the wishlist, even to a signed-in visitor who has one", () => {
    account.value = { status: "signed-in", user: null };
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    const { store } = wishlistStore(wishlistData(["arches"]));
    render(
      <CollectionProvider store={store}>
        <WishlistProvider>
          <CelebrationProvider>
            <SharedCollectionView title="Rae’s collection" parks={["zion"]} />
          </CelebrationProvider>
        </WishlistProvider>
      </CollectionProvider>,
    );
    expect(screen.queryByText(/want to go/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /want to go/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Arches National Park, not yet collected" })).toBeInTheDocument();
  });

  it("shows only the shared parks, without Collect buttons, whatever the visitor has collected", () => {
    seed(["acadia"]);
    render(
      <Shell>
        <SharedCollectionProvider slugs={["zion", "glacier"]}>
          <PatchGrid group="region" show="collected" />
        </SharedCollectionProvider>
      </Shell>,
    );
    expect(screen.getByRole("link", { name: /Zion/ })).toHaveAttribute("href", "/parks/zion");
    expect(screen.getByRole("link", { name: /Glacier/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Acadia/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Collect/ })).not.toBeInTheDocument();
  });

  it("is in the server HTML (a shared link needs no browser storage)", () => {
    const html = renderToString(
      <Shell>
        <SharedCollectionProvider slugs={["zion"]}>
          <PatchGrid group="region" show="collected" />
        </SharedCollectionProvider>
      </Shell>,
    );
    expect(html).toContain("/parks/zion");
  });

  it("park cards show the shared state and no Collect button", () => {
    seed(["acadia"]);
    render(
      <Shell>
        <SharedCollectionProvider slugs={["zion"]}>
          <ParkCardContent slug="zion" />
          <ParkCardContent slug="acadia" />
        </SharedCollectionProvider>
      </Shell>,
    );
    expect(screen.getByText("Collected")).toBeInTheDocument();
    expect(screen.getByText("Not yet collected")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "View park →" })).toHaveLength(2);
  });

  it("never shows a date: the ones inside are made up", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    const { container } = render(
      <Shell>
        <SharedCollectionView title="Rae’s collection" parks={UTAH} />
        <SharedCollectionProvider slugs={UTAH}>
          <ParkCardContent slug="zion" />
        </SharedCollectionProvider>
      </Shell>,
    );
    expect(container.innerHTML).not.toMatch(/\b2000-|, 2000|Jan(uary)? 1/);
  });

  it("never writes to the visitor's collection", () => {
    seed(["acadia"]);
    const before = localStorage.getItem(STORAGE_KEY);
    render(
      <Shell>
        <SharedCollectionProvider slugs={["zion"]}>
          <PatchGrid group="region" show="collected" />
        </SharedCollectionProvider>
      </Shell>,
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before);
  });

  it("lists earned milestones only, and nothing when there are none", () => {
    const { container, rerender } = render(<SharedMilestones data={orderedCollection(UTAH)} />);
    const list = screen.getByRole("list");
    expect(within(list).getByText("Mighty 5")).toBeInTheDocument();
    expect(within(list).getByText("First park")).toBeInTheDocument();
    expect(within(list).queryByText("All 63")).not.toBeInTheDocument();
    rerender(<SharedMilestones data={orderedCollection([])} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("the collection page", () => {
  it("links to the share page", () => {
    render(
      <Shell>
        <CollectionHeading />
      </Shell>,
    );
    expect(screen.getByRole("link", { name: "Share" })).toHaveAttribute("href", "/share");
  });
});
