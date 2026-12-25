import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider, useCollectAction, type CelebrationStep } from "@/components/celebration/celebration-context";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionStore } from "@/lib/collection/types";
import * as visitsContext from "@/components/visits/visits-context";

const { confettiFire } = vi.hoisted(() => ({ confettiFire: Object.assign(vi.fn(), { reset: vi.fn() }) }));

vi.mock("canvas-confetti", () => {
  const confetti = Object.assign(vi.fn(), { create: vi.fn(() => confettiFire) });
  return { default: confetti };
});

function setReducedMotion(reduce: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduce && query.includes("prefers-reduced-motion: reduce"),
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

const UTAH_FOUR = ["arches", "bryce-canyon", "canyonlands", "zion"];

function seeded(slugs: string[] = UTAH_FOUR): CollectionStore {
  const store = new LocalStorageStore(null);
  slugs.forEach((slug, i) => store.setCollected(slug, true, new Date(Date.UTC(2026, 0, 1 + i))));
  return store;
}

function Buttons() {
  const { toggle, isCollected } = useCollectAction();
  return (
    <div>
      {["capitol-reef", "zion", "acadia", "yosemite"].map((slug) => (
        <button key={slug} type="button" onClick={() => toggle(slug)}>
          {`toggle ${slug}`}
          {isCollected(slug) ? " (collected)" : ""}
        </button>
      ))}
    </div>
  );
}

function setup(store: CollectionStore = seeded(), onFinished?: (shown: CelebrationStep[]) => void) {
  const user = userEvent.setup();
  render(
    <CollectionProvider store={store}>
      <CelebrationProvider onFinished={onFinished}>
        <Buttons />
      </CelebrationProvider>
    </CollectionProvider>,
  );
  return { user, store };
}

/** Renders the providers and hands back `toggle`, for sequences a modal dialog would block clicks on. */
function setupApi(store: CollectionStore = seeded()) {
  let latest: (slug: string) => void = () => {};
  const api = { toggle: (slug: string) => latest(slug) };
  const Capture = ({ onToggle }: { onToggle: (t: (slug: string) => void) => void }) => {
    const { toggle } = useCollectAction();
    useEffect(() => onToggle(toggle), [onToggle, toggle]);
    return null;
  };
  render(
    <CollectionProvider store={store}>
      <CelebrationProvider>
        <Capture onToggle={(t) => (latest = t)} />
      </CelebrationProvider>
    </CollectionProvider>,
  );
  return { api, store, user: userEvent.setup() };
}

const dialog = () => screen.queryByRole("dialog");
const heading = () => screen.getByRole("heading", { level: 2 });

describe("collect celebration", () => {
  beforeEach(() => {
    setReducedMotion(false);
    confettiFire.mockClear();
  });
  afterEach(cleanup);

  it("walks park → milestone → state, then closes", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));

    expect(screen.getByRole("dialog", { name: "Capitol Reef National Park" })).toBeInTheDocument();
    expect(screen.getByText("Patch collected")).toBeInTheDocument();
    expect(screen.getByText(/park 5 of 63/)).toBeInTheDocument();
    expect(screen.getByText(/^Collected · [A-Z][a-z]{2} \d{1,2}, \d{4} · park 5 of 63$/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("dialog", { name: "Mighty 5" })).toBeInTheDocument();
    expect(screen.getByText("Milestone unlocked")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("dialog", { name: "Utah" })).toBeInTheDocument();
    expect(screen.getByText("State complete")).toBeInTheDocument();
    expect(screen.getByText("Every national park in Utah collected")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(dialog()).toBeNull());
  });

  it("each step can be shared, with Enter still advancing", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    const share = () => screen.getByRole("link", { name: /^Share this/ });
    expect(share()).toHaveAttribute("href", "/share?f=park-capitol-reef");
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(share()).toHaveAttribute("href", "/share?f=badge-m5");
    await user.keyboard("{Enter}");
    expect(share()).toHaveAttribute("href", "/share?f=state-ut");
  });

  it("Share closes the whole celebration, and it does not count as finished", async () => {
    const onFinished = vi.fn();
    const { user } = setup(seeded(), onFinished);
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    await user.click(screen.getByRole("link", { name: /^Share this/ }));
    await waitFor(() => expect(dialog()).toBeNull());
    expect(onFinished).not.toHaveBeenCalled();

    // The next celebration is reported as usual.
    await user.click(screen.getByRole("button", { name: "toggle yosemite" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(onFinished).toHaveBeenCalledTimes(1));
  });

  it("onFinished reports every step shown, once, when the last one is done", async () => {
    const onFinished = vi.fn();
    const { user } = setup(seeded(), onFinished);
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(onFinished).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(onFinished).toHaveBeenCalledTimes(1));
    expect(onFinished.mock.calls[0][0].map((s: CelebrationStep) => s.kind)).toEqual(["park", "milestone", "state"]);
  });

  it("onFinished reports only the steps reached when the dialog is closed early", async () => {
    const onFinished = vi.fn();
    const { user } = setup(seeded(), onFinished);
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(onFinished).toHaveBeenCalledTimes(1));
    expect(onFinished.mock.calls[0][0].map((s: CelebrationStep) => s.kind)).toEqual(["park"]);
  });

  it("un-collecting a collected park shows no dialog", async () => {
    const { user, store } = setup();
    await user.click(screen.getByRole("button", { name: "toggle zion (collected)" }));
    expect(store.getSnapshot().parks.zion).toBeUndefined();
    expect(dialog()).toBeNull();
  });

  it("re-collecting a park celebrates it again (without repeating milestones)", async () => {
    const { user } = setup(seeded(["zion"]));
    await user.click(screen.getByRole("button", { name: "toggle zion (collected)" }));
    expect(dialog()).toBeNull();

    await user.click(screen.getByRole("button", { name: "toggle zion" }));
    expect(heading()).toHaveTextContent("Zion National Park");
    // "First park" was locked again after un-collecting, so it unlocks again.
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(heading()).toHaveTextContent("First park");
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(dialog()).toBeNull());
  });

  it("a milestone that was already unlocked is not celebrated again", async () => {
    const { user } = setup(seeded(["zion"]));
    await user.click(screen.getByRole("button", { name: "toggle acadia" }));
    expect(heading()).toHaveTextContent("Acadia National Park");
    // Acadia completes Maine, but "First park" was already unlocked.
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(heading()).toHaveTextContent("Maine");
    expect(screen.queryByText("First park")).toBeNull();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("appends a second collect to the queue instead of replacing it", async () => {
    const { store } = setup(seeded(["zion"]));
    const Probe = () => {
      const { toggle } = useCollectAction();
      return (
        <button type="button" onClick={() => { toggle("yosemite"); toggle("capitol-reef"); }}>
          double
        </button>
      );
    };
    cleanup();
    const user = userEvent.setup();
    render(
      <CollectionProvider store={store}>
        <CelebrationProvider>
          <Probe />
        </CelebrationProvider>
      </CollectionProvider>,
    );
    await user.click(screen.getByRole("button", { name: "double" }));
    expect(heading()).toHaveTextContent("Yosemite National Park");
    expect(screen.getByText(/park 2 of 63/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(heading()).toHaveTextContent("Capitol Reef National Park");
    expect(screen.getByText(/park 3 of 63/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("closing the dialog clears the whole queue", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    expect(heading()).toHaveTextContent("Capitol Reef National Park");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(dialog()).toBeNull());
  });

  it("focuses the primary button so Enter advances", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(heading()).toHaveTextContent("Mighty 5");
  });

  it("does not fire confetti with reduced motion", async () => {
    setReducedMotion(true);
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    expect(heading()).toHaveTextContent("Capitol Reef National Park");
    // Let the lazy confetti import settle (the path that fires without reduced motion), then check.
    await act(() => vi.dynamicImportSettled());
    await act(() => vi.dynamicImportSettled());
    expect(confettiFire).not.toHaveBeenCalled();
  });

  it("fires confetti once per open, not per step", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    await waitFor(() => expect(confettiFire).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await act(() => vi.dynamicImportSettled());
    expect(confettiFire).toHaveBeenCalledTimes(1);
  });

  it("a direct store change (another tab) shows no dialog", async () => {
    const { store } = setup();
    act(() => store.setCollected("capitol-reef", true));
    expect(screen.getByRole("button", { name: "toggle capitol-reef (collected)" })).toBeInTheDocument();
    expect(dialog()).toBeNull();
  });

  describe("rapid toggles", () => {
    it("collect then un-collect in one go: not collected, no dialog", () => {
      const { api, store } = setupApi();
      act(() => {
        api.toggle("capitol-reef");
        api.toggle("capitol-reef");
      });
      expect(store.getSnapshot().parks["capitol-reef"]).toBeUndefined();
      expect(dialog()).toBeNull();
    });

    it("un-collecting the park being celebrated closes the dialog", async () => {
      const { api, store } = setupApi();
      act(() => api.toggle("capitol-reef"));
      expect(screen.getByRole("dialog", { name: "Capitol Reef National Park" })).toBeInTheDocument();
      act(() => api.toggle("capitol-reef"));
      expect(store.getSnapshot().parks["capitol-reef"]).toBeUndefined();
      await waitFor(() => expect(dialog()).toBeNull());
    });

    it("toggle a, toggle b, toggle a: only b's steps remain", async () => {
      const { api, user } = setupApi(seeded(["zion"]));
      act(() => api.toggle("acadia")); // park + Maine
      act(() => api.toggle("yosemite")); // park
      act(() => api.toggle("acadia")); // un-collect: Acadia and Maine go
      expect(screen.getByRole("dialog", { name: "Yosemite National Park" })).toBeInTheDocument();
      expect(screen.queryByText(/Acadia/)).toBeNull();
      await user.click(screen.getByRole("button", { name: "Done" }));
      await waitFor(() => expect(dialog()).toBeNull());
    });

    it("skips a queued park step whose park was un-collected elsewhere", async () => {
      const { api, store, user } = setupApi(seeded(["zion"]));
      act(() => api.toggle("yosemite"));
      act(() => api.toggle("acadia"));
      act(() => store.setCollected("acadia", false)); // e.g. another tab
      expect(screen.getByRole("dialog", { name: "Yosemite National Park" })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Done" }));
      await waitFor(() => expect(dialog()).toBeNull());
    });

    it("closing mid-queue, then collecting again, fires confetti once more", async () => {
      const { api, user } = setupApi();
      act(() => api.toggle("capitol-reef"));
      expect(screen.getByRole("dialog", { name: "Capitol Reef National Park" })).toBeInTheDocument();
      await act(() => vi.dynamicImportSettled());
      expect(confettiFire).toHaveBeenCalledTimes(1);

      await user.keyboard("{Escape}");
      await waitFor(() => expect(dialog()).toBeNull());

      act(() => api.toggle("acadia"));
      expect(screen.getByRole("dialog", { name: "Acadia National Park" })).toBeInTheDocument();
      await act(() => vi.dynamicImportSettled());
      expect(confettiFire).toHaveBeenCalledTimes(2);
    });
  });
});

describe("where to add visits", () => {
  const WHERE = "Add visits and personal notes anytime from your Collection page.";
  const visits = (state: "ready" | "off") =>
    vi.spyOn(visitsContext, "useVisits").mockReturnValue({
      state, visitsFor: () => [], add: vi.fn(), update: vi.fn(), remove: vi.fn(), reload: async () => {},
    });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("is said with the park, not with what it unlocked", async () => {
    visits("ready");
    const { user } = setup(seeded([]));
    await user.click(screen.getByRole("button", { name: "toggle zion" }));
    expect(await screen.findByText(WHERE)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Milestone unlocked")).toBeInTheDocument();
    expect(screen.queryByText(WHERE)).toBeNull();
  });

  it("isn't said to a guest, who can't yet", async () => {
    visits("off");
    const { user } = setup(seeded([]));
    await user.click(screen.getByRole("button", { name: "toggle zion" }));
    await screen.findByRole("dialog");
    expect(screen.queryByText(WHERE)).toBeNull();
  });
});

describe("where to go next", () => {
  const link = (name: string) => screen.queryByRole("link", { name });
  afterEach(cleanup);

  it("offers the park in the collection, sharing it, and its page", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    expect(link("Collection")).toHaveAttribute("href", "/collection?park=capitol-reef");
    expect(link("Share this park")).toHaveAttribute("href", "/share?f=park-capitol-reef");
    expect(link("View Capitol Reef park page")).toHaveAttribute("href", "/parks/capitol-reef");

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(link("Collection")).toHaveAttribute("href", "/collection");
    expect(link("Share this badge")).toBeInTheDocument();
    expect(link("View Capitol Reef park page")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(link("Share this state")).toBeInTheDocument();
  });

  it.each(["Collection", "View Capitol Reef park page"])("%s closes the window without counting as finished", async (name) => {
    const onFinished = vi.fn();
    const { user } = setup(seeded(), onFinished);
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    await user.click(link(name)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onFinished).not.toHaveBeenCalled();
  });
});
