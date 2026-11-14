import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider, useCollectAction } from "@/components/celebration/celebration-context";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionStore } from "@/lib/collection/types";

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

function setup(store: CollectionStore = seeded()) {
  const user = userEvent.setup();
  render(
    <CollectionProvider store={store}>
      <CelebrationProvider>
        <Buttons />
      </CelebrationProvider>
    </CollectionProvider>,
  );
  return { user, store };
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

    expect(heading()).toHaveTextContent("Capitol Reef National Park");
    expect(screen.getByText("Patch collected")).toBeInTheDocument();
    expect(screen.getByText(/park 5 of 63/)).toBeInTheDocument();
    expect(screen.getByText(/^Collected · [A-Z][a-z]{2} \d{1,2}, \d{4} · park 5 of 63$/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(heading()).toHaveTextContent("Mighty 5");
    expect(screen.getByText("Milestone unlocked")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(heading()).toHaveTextContent("Utah");
    expect(screen.getByText("State complete")).toBeInTheDocument();
    expect(screen.getByText("Every national park in Utah collected")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(dialog()).toBeNull());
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
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await new Promise((r) => setTimeout(r, 20));
    expect(confettiFire).not.toHaveBeenCalled();
  });

  it("fires confetti once per open, not per step", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "toggle capitol-reef" }));
    await waitFor(() => expect(confettiFire).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await new Promise((r) => setTimeout(r, 20));
    expect(confettiFire).toHaveBeenCalledTimes(1);
  });

  it("a direct store change (another tab) shows no dialog", async () => {
    const { store } = setup();
    act(() => store.setCollected("capitol-reef", true));
    expect(screen.getByRole("button", { name: "toggle capitol-reef (collected)" })).toBeInTheDocument();
    expect(dialog()).toBeNull();
  });
});
