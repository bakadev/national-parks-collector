import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({ status: "guest" as "loading" | "guest" | "signed-in" }));
const auth = vi.hoisted(() => ({ signInWithGoogle: vi.fn() }));

vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => ({ status: account.status }) }));
const toast = vi.hoisted(() => ({ message: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: auth.signInWithGoogle }));

import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { useWishlist, WishlistProvider } from "@/components/wishlist/wishlist-context";
import { WishlistToggle } from "@/components/wishlist/wishlist-toggle";
import { CollectionProvider } from "@/lib/collection/context";
import type { CollectionData } from "@/lib/collection/types";
import { ViewOnlyProvider } from "@/lib/collection/view-only";
import { rememberIntent, takeIntent } from "@/lib/wishlist-intent";
import { wishlistData, wishlistStore } from "@/test/wishlist-store";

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
  const { store, calls } = wishlistStore(initial);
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

describe("a tap while we can't tell who this is", () => {
  const TEXT = "Can’t connect right now. We’ll finish this once we can.";
  beforeEach(() => {
    toast.message.mockReset();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => void vi.useRealTimers());
  const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

  it("says so after a few seconds, once", async () => {
    setup("loading");
    await tap();
    await wait(2000);
    expect(toast.message).not.toHaveBeenCalled();
    await wait(2000);
    expect(toast.message.mock.calls).toEqual([[TEXT, { id: "wishlist-waiting" }]]);
    await wait(10_000);
    expect(toast.message).toHaveBeenCalledTimes(1);
  });

  it("says nothing when the answer comes quickly, or the tap is undone", async () => {
    const { become } = setup("loading");
    await tap();
    await tap();
    await wait(5000);
    await tap("arches");
    await become("signed-in");
    await wait(5000);
    expect(toast.message).not.toHaveBeenCalled();
  });
});

describe("WishlistToggle", () => {
  function renderToggle(variant: "pill" | "icon", data?: CollectionData, viewOnly = false) {
    account.status = "signed-in";
    const { store } = wishlistStore(data);
    return render(
      <CollectionProvider store={store}>
        <WishlistProvider>
          <CelebrationProvider>
            <ViewOnlyProvider value={viewOnly}>
              <WishlistToggle slug="zion" name="Zion" variant={variant} />
            </ViewOnlyProvider>
          </CelebrationProvider>
        </WishlistProvider>
      </CollectionProvider>,
    );
  }

  it.each(["pill", "icon"] as const)("%s: is named for the park and shows whether it's on the list", async (variant) => {
    renderToggle(variant);
    const button = screen.getByRole("button", { name: "Want to go Zion" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveAccessibleName("Want to go Zion");
  });

  it("icon: says what it is on hover; the pill already does", async () => {
    renderToggle("icon");
    await userEvent.hover(screen.getByRole("button", { name: "Want to go Zion" }));
    await waitFor(() => expect(document.querySelector("[data-slot=tooltip-content]")).toHaveTextContent("Want to go"));
    cleanup();
    renderToggle("pill");
    expect(document.querySelector("[data-slot=tooltip-trigger]")).toBeNull();
  });

  it("isn't shown for a collected park", () => {
    renderToggle("pill", wishlistData([], ["zion"]));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("isn't shown on someone else's collection", () => {
    renderToggle("pill", undefined, true);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
