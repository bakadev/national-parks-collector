import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import type { CollectionStore } from "@/lib/collection/types";
import type { Visit } from "@/lib/visits";
import { useVisits, VisitsProvider } from "./visits-context";

const { account, api } = vi.hoisted(() => ({
  account: { value: {} as Record<string, unknown> },
  api: { load: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn() },
}));
vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => account.value }));
vi.mock("@/lib/visits-api", () => ({ visitsApi: api }));

const visit = (id: string, year: number, note = ""): Visit => ({ id, year, month: null, day: null, note, public: false });
/** The server's answer. */
const loaded = (visits: Record<string, Visit[]>, shown = false) => ({ visits, shown });
const signIn = (id: string, ready = true) => (account.value = { status: "signed-in", user: { id }, ready, refreshUser: vi.fn() });
const signOut = () => (account.value = { status: "guest", user: null, ready: false });

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

let visits: ReturnType<typeof useVisits>;
function Probe() {
  const value = useVisits();
  useEffect(() => void (visits = value), [value]);
  return <p>{`${value.state}: ${value.visitsFor("zion").map((v) => v.id + v.note).join(",")}`}</p>;
}

function collection(settled?: CollectionStore["settled"]): CollectionStore {
  const store = new LocalStorageStore(null) as CollectionStore;
  store.setCollected("zion", true);
  if (settled) store.settled = settled;
  return store;
}
const tree = (store: CollectionStore) => (
  <CollectionProvider store={store}>
    <VisitsProvider>
      <Probe />
    </VisitsProvider>
  </CollectionProvider>
);
const show = (store = collection()) => render(tree(store));
const says = (text: string) => screen.findByText(text);

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.load.mockResolvedValue(loaded({ zion: [visit("a", 2020)] }));
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);

describe("loading", () => {
  it("waits for the account's parks, then loads, and again when the tab comes back", async () => {
    signIn("u1", false);
    const store = collection();
    const { rerender } = show(store);
    expect(screen.getByText("loading:")).toBeInTheDocument();
    expect(api.load).not.toHaveBeenCalled();
    signIn("u1");
    rerender(tree(store));
    await says("ready: a");
    api.load.mockResolvedValue(loaded({ zion: [visit("b", 2021), visit("a", 2020)] }));
    act(() => void window.dispatchEvent(new Event("focus")));
    await says("ready: b,a");
  });

  it("knows whether the shared page shows visits, and asks again when told to", async () => {
    signIn("u1");
    show();
    expect(visits.shown).toBe(false);
    await says("ready: a");
    api.load.mockResolvedValue(loaded({ zion: [visit("a", 2020)] }, true));
    await act(() => visits.reload());
    expect(visits.shown).toBe(true);
  });

  it("asks nothing for a guest", () => {
    signOut();
    show();
    expect(screen.getByText("off:")).toBeInTheDocument();
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(api.load).not.toHaveBeenCalled();
  });

  it("refuses a save once signed out, as the server would, so the form can say so", async () => {
    signOut();
    show();
    const input = { year: 2020, month: null, day: null, note: "", public: false };
    await expect(visits.add("zion", input)).rejects.toMatchObject({ status: 401 });
    await expect(visits.update("a", input)).rejects.toMatchObject({ status: 401 });
  });

  it("says when it failed, and tries again when asked", async () => {
    signIn("u1");
    api.load.mockRejectedValueOnce(new Error("offline"));
    show();
    await says("failed:");
    await act(() => visits.reload());
    await says("ready: a");
  });

  it("keeps what it has when a later load fails", async () => {
    signIn("u1");
    show();
    await says("ready: a");
    api.load.mockRejectedValueOnce(new Error("offline"));
    await act(() => visits.reload());
    expect(screen.getByText("ready: a")).toBeInTheDocument();
  });

  it("shows no visits for a park that isn't collected", async () => {
    signIn("u1");
    const store = collection();
    show(store);
    await says("ready: a");
    act(() => store.setCollected("zion", false));
    expect(screen.getByText("ready:")).toBeInTheDocument();
  });

  it("asks again once a park has been removed, so its old visits can't come back with it", async () => {
    signIn("u1");
    const removed = deferred<void>();
    const store = collection(() => removed.promise);
    show(store);
    await says("ready: a");
    api.load.mockResolvedValue(loaded({}));
    act(() => store.setCollected("zion", false));
    expect(api.load).toHaveBeenCalledTimes(1);
    await act(async () => removed.resolve());
    expect(api.load).toHaveBeenCalledTimes(2);
    act(() => store.setCollected("zion", true));
    await says("ready:");
  });
});

describe("changing visits", () => {
  const input = { year: 2022, month: null, day: null, note: "", public: false };

  it("waits for the park itself to be saved before adding to it", async () => {
    signIn("u1");
    const saved = deferred<void>();
    show(collection(() => saved.promise));
    await says("ready: a");
    api.add.mockResolvedValue(visit("n", 2022));
    const adding = visits.add("zion", input);
    await act(async () => {});
    expect(api.add).not.toHaveBeenCalled();
    await act(async () => {
      saved.resolve();
      await adding;
    });
    expect(api.add).toHaveBeenCalledWith("zion", input);
    await says("ready: n,a");
  });

  it("changes the list only when the server has", async () => {
    signIn("u1");
    show();
    await says("ready: a");
    api.update.mockRejectedValueOnce(new Error("offline"));
    await expect(act(() => visits.update("a", input))).rejects.toThrow("offline");
    api.remove.mockRejectedValueOnce(new Error("offline"));
    await expect(act(() => visits.remove("a"))).rejects.toThrow("offline");
    expect(screen.getByText("ready: a")).toBeInTheDocument();
    api.update.mockResolvedValue(visit("a", 2022, "!"));
    await act(() => visits.update("a", input));
    await says("ready: a!");
    api.remove.mockResolvedValue(undefined);
    await act(() => visits.remove("a"));
    await says("ready:");
  });

  it("isn't undone by an older load that lands later", async () => {
    signIn("u1");
    show();
    await says("ready: a");
    const slow = deferred<ReturnType<typeof loaded>>();
    api.load.mockReturnValueOnce(slow.promise);
    const reloading = visits.reload();
    api.add.mockResolvedValue(visit("n", 2022));
    api.load.mockResolvedValue(loaded({ zion: [visit("n", 2022), visit("a", 2020)] }));
    await act(() => visits.add("zion", input));
    await act(async () => {
      slow.resolve(loaded({ zion: [visit("a", 2020)] }));
      await reloading;
    });
    expect(screen.getByText("ready: n,a")).toBeInTheDocument();
  });
});

describe("privacy on a shared computer", () => {
  it("forgets one person's visits before showing the next, and ignores their late answers", async () => {
    signIn("u1");
    const late = deferred<ReturnType<typeof loaded>>();
    api.load.mockResolvedValueOnce(loaded({ zion: [visit("mine", 2020)] })).mockReturnValueOnce(late.promise);
    const store = collection();
    const { rerender } = show(store);
    await says("ready: mine");
    void visits.reload();
    api.load.mockReturnValue(new Promise(() => {}));
    signIn("u2");
    rerender(tree(store));
    expect(screen.getByText("loading:")).toBeInTheDocument();
    await act(async () => late.resolve(loaded({ zion: [visit("mine", 2020)] })));
    expect(screen.getByText("loading:")).toBeInTheDocument();
    signOut();
    rerender(tree(store));
    expect(screen.getByText("off:")).toBeInTheDocument();
  });

  it("never writes a visit to the browser", async () => {
    signIn("u1");
    api.load.mockResolvedValue(loaded({ zion: [visit("a", 1987, "SECRET")] }));
    show();
    await says("ready: aSECRET");
    const kept = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
    expect(kept).not.toMatch(/SECRET|1987/);
  });
});

it("is quietly off without a provider, as on a shared page", async () => {
  render(<Probe />);
  await waitFor(() => expect(screen.getByText("off:")).toBeInTheDocument());
});
