import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { SharedCollectionView } from "@/components/share/shared-collection-view";
import { wishlistData, wishlistStore } from "@/test/wishlist-store";
import { WishlistProvider } from "@/components/wishlist/wishlist-context";
import { PatchGrid } from "@/components/collection/patch-grid";
import { ParkCardContent } from "@/components/map/park-card";
import { ShareButton } from "@/components/share/share-dialog";
import { SharedCollectionProvider } from "@/components/share/shared-collection-provider";
import { SharedMilestones } from "@/components/share/shared-milestones";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import { STORAGE_KEY } from "@/lib/collection/local-storage-store";
import { SHARE_NAME_KEY, orderedCollection } from "@/lib/share";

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

describe("share dialog", () => {
  it("builds the link from the collection and the name, and copies it", async () => {
    seed(["acadia"]);
    const writeText = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(
      <Shell>
        <ShareButton />
      </Shell>,
    );
    await user.click(screen.getByRole("button", { name: "Share" }));
    const dialog = await screen.findByRole("dialog", { name: "Share your collection" });
    const link = within(dialog).getByLabelText("Link") as HTMLInputElement;
    expect(link.value).toBe(`${window.location.origin}/share?c=1AQAAAAAAAAA`);

    await user.type(within(dialog).getByLabelText(/Your name/), "Travis W");
    expect(link.value).toBe(`${window.location.origin}/share?c=1AQAAAAAAAAA&n=Travis+W`);
    expect(localStorage.getItem(SHARE_NAME_KEY)).toBe("Travis W");
    expect(within(dialog).getByRole("link", { name: /Preview/ })).toHaveAttribute("href", "/share?c=1AQAAAAAAAAA&n=Travis+W");

    await user.click(within(dialog).getByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith(link.value);
    expect(await within(dialog).findByText("Link copied")).toBeInTheDocument();
  });

  it("remembers the name and offers the system share sheet where there is one", async () => {
    seed(["acadia", "zion"]);
    localStorage.setItem(SHARE_NAME_KEY, "Sam");
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    const user = userEvent.setup();
    render(
      <Shell>
        <ShareButton />
      </Shell>,
    );
    await user.click(screen.getByRole("button", { name: "Share" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText(/Your name/)).toHaveValue("Sam");
    await user.click(within(dialog).getByRole("button", { name: "Share…" }));
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Sam’s collection", url: expect.stringContaining("&n=Sam") }),
    );
    // @ts-expect-error -- remove the stub
    delete navigator.share;
  });

  it("asks for a first park when nothing is collected", async () => {
    const user = userEvent.setup();
    render(
      <Shell>
        <ShareButton />
      </Shell>,
    );
    await user.click(screen.getByRole("button", { name: "Share" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Collect your first park/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Link")).not.toBeInTheDocument();
  });
});

describe("share dialog (signed in)", () => {
  const CODE = "abcdefghij";
  const signedIn = () => {
    account.value = {
      status: "signed-in",
      user: { id: "u1", name: "Sam", image: null, email: "s@example.com" },
    };
  };
  const reply = (body: unknown, ok = true) =>
    Promise.resolve({
      ok,
      status: ok ? 200 : 500,
      json: () => Promise.resolve(body),
    } as Response);

  async function open(fetchMock: ReturnType<typeof vi.fn>) {
    signedIn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(
      <Shell>
        <ShareButton />
      </Shell>,
    );
    await user.click(screen.getByRole("button", { name: "Share" }));
    return {
      user,
      dialog: await screen.findByRole("dialog", {
        name: "Share your collection",
      }),
    };
  }

  it("shows the live link, with Copy and a preview, and no name field", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const fetchMock = vi.fn(() => gate.then(() => reply({ code: CODE, state: "on" })));
    const { user, dialog } = await open(fetchMock);
    expect(within(dialog).getByText(/Loading/)).toBeInTheDocument();
    release();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const link = (await within(dialog).findByLabelText("Link")) as HTMLInputElement;
    expect(fetchMock).toHaveBeenCalledWith("/api/me/share", expect.anything());
    expect(link.value).toBe(`${window.location.origin}/c/${CODE}`);
    expect(within(dialog).queryByLabelText(/Your name/)).not.toBeInTheDocument();
    const preview = within(dialog).getByRole("link", { name: /Preview/ });
    expect(preview).toHaveAttribute("href", `/c/${CODE}`);
    expect(preview).toHaveAttribute("target", "_blank");
    expect(preview).toHaveAttribute("rel", expect.stringContaining("noopener"));
    await user.click(within(dialog).getByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith(link.value);
    expect(await within(dialog).findByText("Link copied")).toBeInTheDocument();
  });

  it("offers to turn sharing on when it is off, then shows the link", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      init?.method === "PATCH" ? reply({ code: CODE, state: "on" }) : reply({ code: CODE, state: "off" }),
    );
    const { user, dialog } = await open(fetchMock);
    expect(await within(dialog).findByText("Sharing is off")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Link")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Turn on sharing" }));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me/share",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ enabled: true }),
      }),
    );
    expect(((await within(dialog).findByLabelText("Link")) as HTMLInputElement).value).toBe(
      `${window.location.origin}/c/${CODE}`,
    );
  });

  it("shows a short error with a retry when the link can't be loaded", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => reply({}, false))
      .mockImplementation(() => reply({ code: CODE, state: "on" }));
    const { user, dialog } = await open(fetchMock);
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/Couldn.t load/);
    await user.click(within(dialog).getByRole("button", { name: "Try again" }));
    expect(await within(dialog).findByLabelText("Link")).toBeInTheDocument();
  });

  it("stays the name-and-link dialog for guests", async () => {
    seed(["acadia"]);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(
      <Shell>
        <ShareButton />
      </Shell>,
    );
    await user.click(screen.getByRole("button", { name: "Share" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText(/Your name/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
