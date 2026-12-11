import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

import { AccountControl } from "@/components/account/account-menu";
import { SignInButton } from "@/components/account/sign-in-button";

const signOut = vi.fn(async () => {});
const user = (over: Record<string, unknown> = {}) => ({
  id: "u1",
  name: "ada lovelace",
  image: null,
  email: "ada@example.com",
  ...over,
});
const set = (status: string, u: unknown = null) => {
  account.value = { status, user: u, signOut, refreshUser: vi.fn() };
};

describe("account control in the header", () => {
  beforeEach(() => {
    push.mockReset();
    signOut.mockReset();
    signOut.mockResolvedValue(undefined);
    toast.error.mockReset();
    auth.signInWithGoogle.mockReset();
  });
  afterEach(cleanup);

  test("loading reserves the slot with no button", () => {
    set("loading");
    const { container } = render(<AccountControl />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector("span[aria-hidden].size-11")).not.toBeNull();
  });

  test("guest sees Sign in, which starts Google sign-in", async () => {
    set("guest");
    render(<AccountControl />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalledOnce();
  });

  test("signed in without a photo shows the uppercase first letter", () => {
    set("signed-in", user());
    render(<AccountControl />);
    expect(screen.getByRole("button", { name: "Account menu" })).toHaveTextContent("A");
  });

  test("an empty name falls back to ?", () => {
    set("signed-in", user({ name: "" }));
    render(<AccountControl />);
    expect(screen.getByRole("button", { name: "Account menu" })).toHaveTextContent("?");
  });

  test("with a photo shows the image with empty alt", () => {
    set("signed-in", user({ image: "https://example.com/a.png" }));
    render(<AccountControl />);
    const img = screen.getByRole("button", { name: "Account menu" }).querySelector("img")!;
    expect(img).toHaveAttribute("src", "https://example.com/a.png");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
  });

  test("menu has the name, an Account link and Sign out", async () => {
    set("signed-in", user());
    render(<AccountControl />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(await screen.findByText("ada lovelace")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Account" })).toHaveAttribute("href", "/account");
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeInTheDocument();
  });

  test("Sign out signs out then goes home", async () => {
    set("signed-in", user());
    render(<AccountControl />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });

  test("a failed sign-out shows a toast and stays on the page", async () => {
    signOut.mockRejectedValueOnce(new Error("refused"));
    set("signed-in", user());
    render(<AccountControl />);
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t sign out. Try again.", expect.anything()));
    expect(push).not.toHaveBeenCalled();
  });

  test("a photo that fails to load falls back to the initial", async () => {
    set("signed-in", user({ image: "https://example.com/broken.png" }));
    render(<AccountControl />);
    const trigger = screen.getByRole("button", { name: "Account menu" });
    fireEvent.error(trigger.querySelector("img")!);
    expect(trigger.querySelector("img")).toBeNull();
    expect(trigger).toHaveTextContent("A");
  });
});

describe("SignInButton", () => {
  afterEach(cleanup);

  test("uses a custom label", async () => {
    render(<SignInButton variant="link" label="Sign in to sync" />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in to sync" }));
    expect(auth.signInWithGoogle).toHaveBeenCalled();
  });
});

describe("sign-in button callback", () => {
  afterEach(cleanup);
  beforeEach(() => auth.signInWithGoogle.mockReset());

  test("passes its callbackURL to Google sign-in", async () => {
    render(<SignInButton callbackURL="/account" />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalledWith("/account");
  });

  test("without a callbackURL it returns to the current page", async () => {
    render(<SignInButton />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalledWith(undefined);
  });
});
