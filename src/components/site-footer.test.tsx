import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const account = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const push = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ signInWithGoogle: vi.fn() }));

vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => account.value }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: auth.signInWithGoogle }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/components/share/share-dialog", () => ({
  ShareDialog: ({ open }: { open: boolean }) => (open ? <div role="dialog" aria-label="Share dialog" /> : null),
}));

import { SiteFooter } from "@/components/site-footer";

const signOut = vi.fn(async () => {});
const set = (status: string, user: unknown = null) => {
  account.value = { status, user, signOut };
};

beforeEach(() => {
  for (const fn of [signOut, push, auth.signInWithGoogle, toast.error]) fn.mockReset();
  signOut.mockResolvedValue(undefined);
  set("guest");
});
afterEach(cleanup);

describe("site footer", () => {
  test("is the page's contentinfo landmark with the nav, privacy and NPS links", () => {
    render(<SiteFooter />);
    const footer = within(screen.getByRole("contentinfo"));
    expect(footer.getByRole("link", { name: "Map" })).toHaveAttribute("href", "/");
    expect(footer.getByRole("link", { name: "Collection" })).toHaveAttribute("href", "/collection");
    expect(footer.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    const nps = footer.getByRole("link", { name: "Park info from NPS" });
    expect(nps).toHaveAttribute("href", "https://www.nps.gov");
    expect(nps).toHaveAttribute("target", "_blank");
    expect(nps.getAttribute("rel")).toContain("noreferrer");
  });

  test("the logo links home", () => {
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "NATIONAL PARKS COLLECTOR" })).toHaveAttribute("href", "/");
  });

  test("a guest sees Sign in, which starts Google sign-in", async () => {
    render(<SiteFooter />);
    expect(screen.queryByRole("link", { name: "Account" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalled();
  });

  test("a signed-in person sees Account and Sign out, and signing out returns home", async () => {
    set("signed-in", { id: "u1", name: "Ada", image: null, email: "a@example.com" });
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute("href", "/account");
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith("/");
  });

  test("a failed sign-out shows a toast and stays on the page", async () => {
    signOut.mockRejectedValueOnce(new Error("refused"));
    set("signed-in", { id: "u1", name: "Ada", image: null, email: "a@example.com" });
    render(<SiteFooter />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign out" }));
    expect(toast.error).toHaveBeenCalledWith("Couldn’t sign out. Try again.", expect.anything());
    expect(push).not.toHaveBeenCalled();
  });

  test("while loading, the account column shows neither Sign in nor Account", () => {
    set("loading");
    render(<SiteFooter />);
    expect(screen.getByText("Your account")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Account" })).not.toBeInTheDocument();
  });

  test("shows the current year and the NPS disclaimer", () => {
    render(<SiteFooter />);
    expect(screen.getByText(/^© \d{4} National Parks Collector$/)).toBeInTheDocument();
    expect(screen.getByText("Not affiliated with the National Park Service.")).toBeInTheDocument();
  });

  test("Share your collection opens the share dialog", async () => {
    render(<SiteFooter />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Share your collection" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
