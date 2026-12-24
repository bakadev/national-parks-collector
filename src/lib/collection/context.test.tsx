import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CollectionProvider, useCollection } from "./context";
import { LocalStorageStore } from "./local-storage-store";
import { EMPTY_COLLECTION, type CollectionData, type CollectionStore } from "./types";

const seeded = (): CollectionStore => {
  const store = new LocalStorageStore(null);
  store.setCollected("zion", true, new Date("2026-11-14T12:00:00Z"));
  return store;
};

class ProtoStore implements CollectionStore {
  private data: CollectionData = {
    version: 1,
    parks: { zion: { collectedAt: "2026-01-01T00:00:00.000Z" } },
  };
  private listeners = new Set<() => void>();
  getSnapshot(): CollectionData {
    return this.data ?? EMPTY_COLLECTION;
  }
  subscribe(l: () => void): () => void {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }
  setCollected(): void {
    this.listeners.forEach((l) => l());
  }
}

function Probe({ log }: { log?: Array<{ hydrated: boolean; collected: ReadonlySet<string> }> }) {
  const { hydrated, collected } = useCollection();
  log?.push({ hydrated, collected });
  return (
    <div>
      <span data-testid="h">{String(hydrated)}</span>
      <span data-testid="z">{String(collected.has("zion"))}</span>
    </div>
  );
}

describe("CollectionProvider", () => {
  afterEach(cleanup);

  it("renders hydrated=false first, then true after the effect", () => {
    const log: Array<{ hydrated: boolean; collected: ReadonlySet<string> }> = [];
    render(
      <CollectionProvider store={seeded()}>
        <Probe log={log} />
      </CollectionProvider>,
    );
    expect(log[0].hydrated).toBe(false);
    expect(screen.getByTestId("h").textContent).toBe("true");
  });

  it("marks <body data-hydrated> once mounted, as a signal for e2e tests", () => {
    delete document.body.dataset.hydrated;
    render(
      <CollectionProvider store={seeded()}>
        <Probe />
      </CollectionProvider>,
    );
    expect(document.body.dataset.hydrated).toBe("true");
  });

  it("exposes collected parks from a seeded store after hydration", () => {
    render(
      <CollectionProvider store={seeded()}>
        <Probe />
      </CollectionProvider>,
    );
    expect(screen.getByTestId("z").textContent).toBe("true");
  });

  it("keeps the collected set identity stable while data is unchanged", () => {
    const log: Array<{ hydrated: boolean; collected: ReadonlySet<string> }> = [];
    const store = seeded();
    const { rerender } = render(
      <CollectionProvider store={store}>
        <Probe log={log} />
      </CollectionProvider>,
    );
    rerender(
      <CollectionProvider store={store}>
        <Probe log={log} />
      </CollectionProvider>,
    );
    const last = log.length - 1;
    expect(log[last].collected).toBe(log[last - 1].collected);
  });

  it("works with a store whose methods are prototype methods using this", () => {
    render(
      <CollectionProvider store={new ProtoStore()}>
        <Probe />
      </CollectionProvider>,
    );
    expect(screen.getByTestId("z").textContent).toBe("true");
  });

  it("works with the default store when none is passed", () => {
    window.localStorage.clear();
    render(
      <CollectionProvider>
        <Probe />
      </CollectionProvider>,
    );
    expect(screen.getByTestId("h").textContent).toBe("true");
    expect(screen.getByTestId("z").textContent).toBe("false");
  });

  it("throws a clear error outside a provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/CollectionProvider/);
    spy.mockRestore();
  });

  it("exposes the wishlisted slugs, empty when there is no list", () => {
    function Wishes() {
      return <span data-testid="w">{[...useCollection().wishlisted].join(",")}</span>;
    }
    const fixed = (data: CollectionData): CollectionStore => ({
      getSnapshot: () => data,
      subscribe: () => () => {},
      setCollected: () => {},
    });
    const parks = {};
    const { unmount } = render(
      <CollectionProvider store={fixed({ version: 1, parks, wishlist: { zion: { addedAt: "2026-01-01T00:00:00.000Z" } } })}>
        <Wishes />
      </CollectionProvider>,
    );
    expect(screen.getByTestId("w").textContent).toBe("zion");
    unmount();
    render(
      <CollectionProvider store={seeded()}>
        <Wishes />
      </CollectionProvider>,
    );
    expect(screen.getByTestId("w").textContent).toBe("");
  });
});
