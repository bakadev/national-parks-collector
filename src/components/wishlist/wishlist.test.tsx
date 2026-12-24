import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({ status: "guest" as "loading" | "guest" | "signed-in" }));
const auth = vi.hoisted(() => ({ signInWithGoogle: vi.fn() }));

vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => ({ status: account.status }) }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: auth.signInWithGoogle }));

import { useWishlist, WishlistProvider } from "@/components/wishlist/wishlist-context";
import { CollectionProvider } from "@/lib/collection/context";
import { withWishlist, type CollectionData, type CollectionStore } from "@/lib/collection/types";
import { rememberIntent, takeIntent } from "@/lib/wishlist-intent";

const OLD = "2026-01-01T00:00:00.000Z";

/** An in-memory store with a wishlist, standing in for the account store. */
function memoryStore(initial: CollectionData = { version: 1, parks: {} }) {
  let data = initial;
  const listeners = new Set<() => void>();
  const calls: [string, boolean][] = [];
  const store: CollectionStore = {
    getSnapshot: () => data,
    subscribe: (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    setCollected: () => {},
    setWishlisted: (slug, on) => {
      calls.push([slug, on]);
      const wishlist = { ...data.wishlist };
      if (on) wishlist[slug] = { addedAt: OLD };
      else delete wishlist[slug];
      data = withWishlist(data.parks, wishlist);
      listeners.forEach((l) => l());
    },
  };
  return { store, calls };
}

function setDesktop(desktop: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: desktop && query.includes("min-width"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
}

function Tap({ slug }: { slug: string }) {
  const { toggle, isWishlisted } = useWishlist();
  return (
    <button type="button" aria-pressed={isWishlisted(slug)} onClick={() => toggle(slug)}>
      tap {slug}
    </button>
  );
}

function setup(status: typeof account.status, initial?: CollectionData) {
  account.status = status;
  const { store, calls } = memoryStore(initial);
  const tree = () => (
    <StrictMode>
      <CollectionProvider store={store}>
        <WishlistProvider>
          <Tap slug="zion" />
          <Tap slug="arches" />
        </WishlistProvider>
      </CollectionProvider>
    </StrictMode>
  );
  const { rerender } = render(tree());
  const become = async (next: typeof account.status) => {
    account.status = next;
    rerender(tree());
    await act(async () => {});
  };
  return { calls, become };
}

const tap = (slug = "zion") => userEvent.click(screen.getByRole("button", { name: `tap ${slug}` }));
const prompt = () => screen.findByRole("dialog", { name: "Save Zion for later" });

beforeEach(() => {
  sessionStorage.clear();
  auth.signInWithGoogle.mockReset();
  setDesktop(true);
});
afterEach(cleanup);

describe("WishlistProvider", () => {
  it("signed in: a tap adds, another removes, and nothing opens", async () => {
    const { calls } = setup("signed-in");
    await tap();
    expect(screen.getByRole("button", { name: "tap zion" })).toHaveAttribute("aria-pressed", "true");
    await tap();
    expect(calls).toEqual([
      ["zion", true],
      ["zion", false],
    ]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([true, false])("guest (desktop: %s): a tap opens the prompt and saves nothing", async (desktop) => {
    setDesktop(desktop);
    const { calls } = setup("guest");
    await tap();
    expect(await prompt()).toHaveTextContent(
      "Sign up to keep a list of parks you want to visit. It’s free, and the parks you’ve collected come with you.",
    );
    expect(calls).toEqual([]);
    expect(takeIntent()).toBeNull();
  });

  it("guest: Continue with Google remembers the park, then starts sign-in", async () => {
    setup("guest");
    await tap();
    await prompt();
    let rememberedFirst = false;
    auth.signInWithGoogle.mockImplementation(() => {
      rememberedFirst = sessionStorage.length === 1;
    });
    await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(auth.signInWithGoogle).toHaveBeenCalledTimes(1);
    expect(rememberedFirst).toBe(true);
    expect(takeIntent()).toBe("zion");
  });

  it.each([
    ["Not now", () => userEvent.click(screen.getByRole("button", { name: "Not now" }))],
    ["Esc", () => userEvent.keyboard("{Escape}")],
  ])("guest: %s closes the prompt and forgets the park", async (_n, close) => {
    setup("guest");
    await tap();
    await prompt();
    // Sign-in failed to start, so the prompt is still open with the park remembered.
    await userEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await close();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(takeIntent()).toBeNull();
  });

  it("guest: coming back from Google still signed out saves nothing and opens nothing", async () => {
    rememberIntent("zion");
    const { calls } = setup("guest");
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls).toEqual([]);
  });

  it("closes the prompt for good when the person signs in elsewhere", async () => {
    const { become } = setup("guest");
    await tap();
    await prompt();
    await become("signed-in");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await become("guest");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("loading: a tap waits, then saves once when signed in", async () => {
    const { calls, become } = setup("loading");
    await tap();
    expect(calls).toEqual([]);
    expect(screen.queryByRole("dialog")).toBeNull();
    await become("signed-in");
    expect(calls).toEqual([["zion", true]]);
    await become("signed-in");
    expect(calls).toHaveLength(1);
  });

  it("loading: a tap waits, then opens the prompt when it turns out to be a guest", async () => {
    const { calls, become } = setup("loading");
    await tap();
    await become("guest");
    await prompt();
    expect(calls).toEqual([]);
  });

  it("loading: two taps on one park cancel out, and each park counts separately", async () => {
    const { calls, become } = setup("loading");
    await tap();
    await tap("arches");
    await tap();
    await become("signed-in");
    expect(calls).toEqual([["arches", true]]);
  });
});
