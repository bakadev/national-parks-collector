import { beforeEach, describe, expect, test, vi } from "vitest";

const social = vi.hoisted(() => vi.fn());
vi.mock("better-auth/react", () => ({
  createAuthClient: () => ({ signIn: { social }, useSession: vi.fn(), signOut: vi.fn(), deleteUser: vi.fn() }),
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { SIGN_IN_ERROR, signInWithGoogle } from "./auth-client";

describe("signInWithGoogle", () => {
  beforeEach(() => {
    social.mockReset();
    toast.error.mockReset();
  });

  test("starts Google sign-in, returning to the current page", async () => {
    social.mockResolvedValue({ data: { url: "https://accounts.google.com/x", redirect: true }, error: null });
    await signInWithGoogle();
    expect(social).toHaveBeenCalledWith({ provider: "google", callbackURL: "/" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  test("a refusal ({ error }) shows a toast", async () => {
    social.mockResolvedValue({ data: null, error: { status: 500, message: "boom" } });
    await signInWithGoogle("/collection");
    expect(toast.error).toHaveBeenCalledWith("Couldn’t start sign-in. Try again.", expect.anything());
    expect(SIGN_IN_ERROR).toBe("Couldn’t start sign-in. Try again.");
  });

  test("a network failure shows the same toast instead of rejecting", async () => {
    social.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(signInWithGoogle()).resolves.toBeUndefined();
    expect(toast.error).toHaveBeenCalledWith("Couldn’t start sign-in. Try again.", expect.anything());
  });
});
