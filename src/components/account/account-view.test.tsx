import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const account = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const push = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ signInWithGoogle: vi.fn() }));

vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => account.value }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: auth.signInWithGoogle }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
const visits = vi.hoisted(() => ({ state: "ready", zion: [] as unknown[] }));
vi.mock("@/components/visits/visits-context", () => ({
  useVisits: () => ({ state: visits.state, visitsFor: (slug: string) => (slug === "zion" ? visits.zion : []) }),
}));
vi.mock("sonner", () => ({ toast }));

import { AccountView } from "@/components/account/account-view";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore, STORAGE_KEY } from "@/lib/collection/local-storage-store";

const signOut = vi.fn(async () => {});
const deleteAccount = vi.fn(async () => {});
const refreshUser = vi.fn(async () => {});
const ada = { id: "u1", name: "Ada Lovelace", image: null, email: "ada@example.com", createdAt: "2026-03-14T12:00:00.000Z" };

const set = (status: string, user: unknown = null) => {
  account.value = { status, user, ready: status === "signed-in", signOut, deleteAccount, refreshUser };
};

const fetchMock = vi.fn();

const show = (slugs: string[] = []) => {
  const parks = Object.fromEntries(slugs.map((s) => [s, { collectedAt: "2024-01-01T00:00:00.000Z" }]));
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, parks }));
  return render(
    <CollectionProvider store={new LocalStorageStore()}>
      <AccountView />
    </CollectionProvider>,
  );
};

beforeEach(() => {
  localStorage.clear();
  Object.assign(visits, { state: "ready", zion: [] });
  for (const fn of [signOut, deleteAccount, refreshUser, push, auth.signInWithGoogle, fetchMock, toast.error]) fn.mockReset();
  deleteAccount.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("account page", () => {
  test("a guest is asked to sign in", async () => {
    set("guest");
    show();
    expect(screen.getByText("Sign in to see your account")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalledWith("/account");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("a signed-in user can reach the privacy page", () => {
    set("signed-in", ada);
    show();
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  });

  test("while the session loads it shows neither the guest page nor the account", () => {
    set("loading");
    show();
    expect(screen.queryByText("Sign in to see your account")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Account" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("a signed-in user sees who they are, their collection and deletion, and no sharing", () => {
    set("signed-in", ada);
    show();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Ada Lovelace",
      "Your collection",
      "Your data",
      "Delete account",
    ]);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("your collection", () => {
  beforeEach(() => set("signed-in", ada));

  test("counts parks, states and badges, and leads to the collection", () => {
    // Utah's five parks finish the state.
    show(["zion", "arches", "canyonlands", "bryce-canyon", "capitol-reef"]);
    const card = within(screen.getByRole("region", { name: "Your collection" }));
    expect(card.getByText("Parks").parentElement).toHaveTextContent("5 / 63");
    expect(card.getByText("States").parentElement).toHaveTextContent(/^States1 \/ \d+/);
    expect(card.getByText("Badges").parentElement).toHaveTextContent(/^Badges[1-9]\d* \/ \d+/);
    expect(card.getByRole("link", { name: "View collection" })).toHaveAttribute("href", "/collection");
  });

  test("the name is changed on the Share page, once there is something to share", () => {
    show(["zion"]);
    expect(screen.getByRole("link", { name: "Change it on the Share page" })).toHaveAttribute("href", "/share");
    cleanup();
    show();
    expect(screen.queryByRole("link", { name: "Change it on the Share page" })).toBeNull();
  });
});

describe("who is signed in", () => {
  test("shows the email and signs out to Home", async () => {
    set("signed-in", ada);
    show();
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
    expect(screen.getByText("Your parks stay saved to your account.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });

  test("says when they joined", () => {
    set("signed-in", ada);
    show();
    expect(screen.getByText("Collecting since March 2026")).toBeInTheDocument();
    cleanup();
    set("signed-in", { ...ada, createdAt: null });
    show();
    expect(screen.queryByText(/Collecting since/)).toBeNull();
  });

  test("a failed sign-out shows a toast and stays on the page", async () => {
    signOut.mockRejectedValueOnce(new Error("refused"));
    set("signed-in", ada);
    show();
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t sign out. Try again.", expect.anything()));
    expect(push).not.toHaveBeenCalled();
  });
});

describe("your data", () => {
  test("downloads the parks as a spreadsheet file", async () => {
    set("signed-in", ada);
    let file: Blob | undefined;
    let name = "";
    URL.createObjectURL = vi.fn((blob: Blob) => ((file = blob), "blob:data"));
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    show(["zion"]);
    await userEvent.click(screen.getByRole("button", { name: "Download my data" }));
    expect(name).toBe("my-national-parks.csv");
    expect(await file!.text()).toMatch(/Zion National Park,UT,Collected,\d{4}-\d\d-\d\d/);
    click.mockRestore();
  });

  test("waits for the account's parks, and for something to download", () => {
    set("signed-in", ada);
    show();
    expect(screen.getByRole("button", { name: "Download my data" })).toBeDisabled();
    expect(screen.getByText("Collect a park first, then you can download your list.")).toBeInTheDocument();
    cleanup();
    set("signed-in", ada);
    account.value.ready = false;
    show(["zion"]);
    expect(screen.getByRole("button", { name: "Download my data" })).toBeDisabled();
  });
});

describe("visits", () => {
  const visit = (year: number, month: number | null = null, day: number | null = null, note = "") => ({ id: `${year}`, year, month, day, note });

  test.each([
    [[visit(2024, 10, 14), visit(2019)], "2 visits, most recently October 2024"],
    [[visit(2024)], "1 visit, in 2024"],
  ])("sums them up under the collection", (zion, text) => {
    visits.zion = zion;
    set("signed-in", ada);
    show(["zion"]);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  test.each(["ready", "loading", "failed"])("says nothing with none to count (%s)", (state) => {
    visits.state = state;
    set("signed-in", ada);
    show(["zion"]);
    expect(screen.queryByText(/\d visits?/)).toBeNull();
  });

  test("the download has them, and waits for them", async () => {
    set("signed-in", ada);
    visits.state = "loading";
    show(["zion"]);
    expect(screen.getByRole("button", { name: "Download my data" })).toBeDisabled();
    cleanup();
    visits.state = "failed";
    show(["zion"]);
    expect(screen.getByRole("button", { name: "Download my data" })).toBeDisabled();
    expect(screen.getByText("Couldn’t load your visits, so the download isn’t ready. Reload the page to try again.")).toBeInTheDocument();
    cleanup();
    Object.assign(visits, { state: "ready", zion: [visit(2022, 10, 14, "Gold")] });
    let file: Blob | undefined;
    URL.createObjectURL = vi.fn((blob: Blob) => ((file = blob), "blob:data"));
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    show(["zion"]);
    await userEvent.click(screen.getByRole("button", { name: "Download my data" }));
    expect(await file!.text()).toContain('Zion National Park,2022-10-14,"Gold"');
    click.mockRestore();
  });

  test("deleting the account says they go too", async () => {
    set("signed-in", ada);
    show(["zion"]);
    expect(screen.getByText("This removes your saved parks, your visits and notes, and your share link for good.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete account" }));
    expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(/your saved parks, visits and notes/);
  });
});

describe("danger zone", () => {
  beforeEach(() => set("signed-in", ada));

  const openDialog = async () => {
    await userEvent.click(screen.getByRole("button", { name: "Delete account" }));
    return screen.getByRole("dialog");
  };

  test("the confirmation says what is removed and deletes nothing until confirmed", async () => {
    show();
    const dialog = await openDialog();
    expect(within(dialog).getByText(/permanently removes your account, your saved parks/i)).toBeInTheDocument();
    expect(deleteAccount).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("confirming deletes the account and lands on Home", async () => {
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(deleteAccount).toHaveBeenCalledTimes(1);
  });

  test("never flashes the guest page on the way Home after deleting", async () => {
    deleteAccount.mockImplementation(async () => {
      set("guest");
    });
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(screen.queryByText("Sign in to see your account")).toBeNull();
  });

  test("asks to sign in again when deletion needs a fresh session", async () => {
    deleteAccount.mockRejectedValue(
      Object.assign(new Error("Session expired. Re-authenticate to perform this action."), {
        code: "SESSION_EXPIRED",
      }),
    );
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    expect(await within(dialog).findByText("Sign in again to delete your account")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalledWith("/account");
  });

  test("any other failure is reported and can be retried", async () => {
    deleteAccount.mockRejectedValueOnce(new Error("network"));
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    expect(await within(dialog).findByText("Couldn’t delete your account. Try again.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });
});
