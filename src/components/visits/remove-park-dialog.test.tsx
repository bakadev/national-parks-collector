import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { CollectToggle } from "@/components/collect-toggle";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionStore } from "@/lib/collection/types";
import type { Visit } from "@/lib/visits";

const { visits } = vi.hoisted(() => ({ visits: { count: 0, state: "ready", reload: vi.fn(async () => {}) } }));
vi.mock("./visits-context", () => ({
  useVisits: () => ({
    state: visits.state,
    reload: visits.reload,
    visitsFor: () => Array.from({ length: visits.count }, (_, i): Visit => ({ id: `${i}`, year: 2020, month: null, day: null, note: "", public: false })),
  }),
}));

let refuse: (slug: string, visits: number) => void;

function show(count: number) {
  visits.count = count;
  const store = new LocalStorageStore(null) as CollectionStore;
  store.setCollected("zion", true);
  store.onHasVisits = (listener) => ((refuse = listener), () => {});
  const setCollected = vi.spyOn(store, "setCollected");
  render(
    <CollectionProvider store={store}>
      <CelebrationProvider>
        <CollectToggle slug="zion" name="Zion" />
      </CelebrationProvider>
    </CollectionProvider>,
  );
  return { store, setCollected };
}
const toggle = () => screen.getByRole("button", { name: /Collect(ed)? Zion/, hidden: true });
const collected = () => toggle().getAttribute("aria-pressed") === "true";
const gone = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

beforeEach(() => visits.reload.mockClear());
afterEach(cleanup);

describe("removing a park with visits", () => {
  it("asks first, saying how many visits go with it", async () => {
    const { setCollected } = show(3);
    await userEvent.click(toggle());
    expect(await screen.findByRole("dialog", { name: "Remove Zion?" })).toHaveAccessibleDescription(
      "Your 3 visits and their notes will be deleted too. This can’t be undone.",
    );
    expect(screen.getByRole("button", { name: "Keep Zion" })).toHaveFocus();
    expect(setCollected).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Remove park" }));
    expect(setCollected).toHaveBeenCalledWith("zion", false, undefined, 3);
    await gone();
    expect(collected()).toBe(false);
    expect(toggle()).toHaveFocus();
  });

  it("speaks of one visit as one", async () => {
    show(1);
    await userEvent.click(toggle());
    expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(
      "Your visit and its note will be deleted too. This can’t be undone.",
    );
  });

  it.each([
    ["Keep Zion", () => userEvent.click(screen.getByRole("button", { name: "Keep Zion" }))],
    ["Escape", () => userEvent.keyboard("{Escape}")],
  ])("%s changes nothing", async (_, leave) => {
    show(3);
    await userEvent.click(toggle());
    await screen.findByRole("dialog");
    await leave();
    await gone();
    expect(collected()).toBe(true);
    expect(toggle()).toHaveFocus();
  });

  it("removes a park without visits at once", async () => {
    show(0);
    await userEvent.click(toggle());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(collected()).toBe(false);
  });

  it("asks with the server's count when it knows of visits this tab doesn't", async () => {
    const { setCollected } = show(0);
    act(() => refuse("zion", 4));
    expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(/^Your 4 visits/);
    expect(visits.reload).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Remove park" }));
    expect(setCollected).toHaveBeenCalledWith("zion", false, undefined, 4);
  });
});
