import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const auth = vi.hoisted(() => ({ signInWithGoogle: vi.fn() }));

vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => account.value }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: auth.signInWithGoogle }));
vi.mock("canvas-confetti", () => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  return { default: Object.assign(vi.fn(), { create: vi.fn(() => fire) }) };
});

import { useCollectAction } from "@/components/celebration/celebration-context";
import { SignUpNudges } from "@/components/nudge/sign-up-sheet";
import { SignUpStrip } from "@/components/nudge/sign-up-strip";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";

const SHEET_KEY = "parks-collector:nudge-sheet";
const STRIP_KEY = "parks-collector:nudge-strip";

function setAccount(status: "loading" | "guest" | "signed-in") {
  account.value = { status, user: null, signOut: vi.fn(), refreshUser: vi.fn() };
}

function setMatchMedia(desktop: boolean) {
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

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  auth.signInWithGoogle.mockReset();
  setMatchMedia(true);
  setAccount("guest");
});
afterEach(cleanup);

describe("SignUpStrip", () => {
  it("shows the copy to guests", async () => {
    render(<SignUpStrip />);
    expect(await screen.findByText(/Saved in this browser only\./)).toBeInTheDocument();
    expect(screen.getByText(/to keep your parks on every device\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("starts Google sign-in from the Sign in link", async () => {
    render(<SignUpStrip />);
    await userEvent.click(await screen.findByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalled();
  });

  it.each(["loading", "signed-in"] as const)("renders nothing while %s", (status) => {
    setAccount(status);
    const { container } = render(<SignUpStrip />);
    expect(container).toBeEmptyDOMElement();
  });

  it("hides on dismiss, remembers it for the session, and stays hidden on re-render", async () => {
    const { unmount } = render(<SignUpStrip />);
    await userEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/Saved in this browser only/)).not.toBeInTheDocument();
    expect(sessionStorage.getItem(STRIP_KEY)).toBe("1");
    unmount();
    const { container } = render(<SignUpStrip />);
    expect(container).toBeEmptyDOMElement();
  });
});

function Collect({ slug }: { slug: string }) {
  const { toggle } = useCollectAction();
  return (
    <button type="button" onClick={() => toggle(slug)}>
      collect {slug}
    </button>
  );
}

function renderHost(slugs: string[] = ["zion"]) {
  const store = new LocalStorageStore(null);
  render(
    <CollectionProvider store={store}>
      <SignUpNudges>
        {slugs.map((s) => (
          <Collect key={s} slug={s} />
        ))}
      </SignUpNudges>
    </CollectionProvider>,
  );
  return store;
}

/** Collect a park and click through its whole celebration. */
async function collectAndFinish(slug: string) {
  await userEvent.click(screen.getByRole("button", { name: `collect ${slug}` }));
  for (;;) {
    const next = await screen.findByRole("button", { name: /^(Continue|Done)$/ });
    const done = next.textContent === "Done";
    await userEvent.click(next);
    if (done) return;
  }
}

describe("SignUpSheet", () => {
  it("opens after a guest's first celebration with the park's full name", async () => {
    renderHost();
    await collectAndFinish("zion");
    const dialog = await screen.findByRole("dialog", { name: "Zion National Park is in your collection" });
    expect(dialog).toHaveTextContent("Right now it’s only saved in this browser. Sign in to keep it, and see it on any device.");
    expect(localStorage.getItem(SHEET_KEY)).toBe("1");
  });

  it("closes for good when the person stops being a guest, so it can't come back uncounted after sign-out", async () => {
    const store = new LocalStorageStore(null);
    const tree = () => (
      <CollectionProvider store={store}>
        <SignUpNudges>
          <Collect slug="zion" />
        </SignUpNudges>
      </CollectionProvider>
    );
    const { rerender } = render(tree());
    await collectAndFinish("zion");
    await screen.findByRole("dialog", { name: "Zion National Park is in your collection" });
    setAccount("signed-in");
    rerender(tree());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    setAccount("guest");
    rerender(tree());
    await act(async () => {});
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(SHEET_KEY)).toBe("1");
  });

  it("stays away when the person goes to share instead, without counting", async () => {
    renderHost();
    await userEvent.click(screen.getByRole("button", { name: "collect zion" }));
    await userEvent.click(await screen.findByRole("link", { name: "Share this park" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(localStorage.getItem(SHEET_KEY)).toBeNull();
  });

  it("Continue with Google signs in", async () => {
    renderHost();
    await collectAndFinish("zion");
    await userEvent.click(await screen.findByRole("button", { name: "Continue with Google" }));
    expect(auth.signInWithGoogle).toHaveBeenCalled();
  });

  it("links to the privacy page", async () => {
    renderHost();
    await collectAndFinish("zion");
    expect(await screen.findByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  });

  it("Not now closes it", async () => {
    renderHost();
    await collectAndFinish("zion");
    await userEvent.click(await screen.findByRole("button", { name: "Not now" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(localStorage.getItem(SHEET_KEY)).toBe("1");
  });

  it("also works as a bottom sheet on phones", async () => {
    setMatchMedia(false);
    renderHost();
    await collectAndFinish("zion");
    expect(await screen.findByRole("dialog", { name: "Zion National Park is in your collection" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not now" })).toBeInTheDocument();
  });

  it("does not open a third time, or when the count says it has been shown twice", async () => {
    localStorage.setItem(SHEET_KEY, "2");
    renderHost();
    await collectAndFinish("zion");
    await act(async () => {});
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(SHEET_KEY)).toBe("2");
  });

  it("skips the second showing when only the First park milestone was unlocked", async () => {
    localStorage.setItem(SHEET_KEY, "1");
    renderHost();
    await collectAndFinish("zion");
    await act(async () => {});
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(SHEET_KEY)).toBe("1");
  });

  it.each(["signed-in", "loading"] as const)("never opens while %s", async (status) => {
    setAccount(status);
    renderHost();
    await collectAndFinish("zion");
    await act(async () => {});
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem(SHEET_KEY)).toBeNull();
  });
});
