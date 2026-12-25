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
vi.mock("sonner", () => ({ toast }));

import { AccountView } from "@/components/account/account-view";

const signOut = vi.fn(async () => {});
const deleteAccount = vi.fn(async () => {});
const refreshUser = vi.fn(async () => {});
const ada = { id: "u1", name: "Ada Lovelace", image: null, email: "ada@example.com" };

const set = (status: string, user: unknown = null) => {
  account.value = { status, user, signOut, deleteAccount, refreshUser };
};

type Reply = { ok?: boolean; json?: unknown };
const fetchMock = vi.fn();
/** Routes `METHOD /path` to a canned reply. */
function routes(table: Record<string, Reply>) {
  fetchMock.mockImplementation(async (path: string, init?: RequestInit) => {
    const reply = table[`${init?.method ?? "GET"} ${path}`];
    if (!reply) throw new Error(`unexpected ${init?.method ?? "GET"} ${path}`);
    return { ok: reply.ok ?? true, status: reply.ok === false ? 500 : 200, json: async () => reply.json };
  });
}
const calls = (key: string) =>
  fetchMock.mock.calls.filter(([path, init]) => `${init?.method ?? "GET"} ${path}` === key);

beforeEach(() => {
  for (const fn of [signOut, deleteAccount, refreshUser, push, auth.signInWithGoogle, fetchMock, toast.error]) fn.mockReset();
  deleteAccount.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", fetchMock);
  routes({ "GET /api/me/share": { json: { code: "abc123", state: "on" } } });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("account page", () => {
  test("a guest is asked to sign in", async () => {
    set("guest");
    render(<AccountView />);
    expect(screen.getByText("Sign in to see your account")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalledWith("/account");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("a signed-in user can reach the privacy page", () => {
    set("signed-in", ada);
    render(<AccountView />);
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  });

  test("while the session loads it shows neither the guest page nor the account", () => {
    set("loading");
    render(<AccountView />);
    expect(screen.queryByText("Sign in to see your account")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Account" })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("a signed-in user sees the four cards in order", async () => {
    set("signed-in", ada);
    render(<AccountView />);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Profile", "Sharing", "Signed in with Google", "Danger zone"]);
    await screen.findByRole("switch", { name: "Sharing" });
  });
});

describe("profile card", () => {
  beforeEach(() => set("signed-in", ada));

  test("Save is disabled until the trimmed name changes", async () => {
    render(<AccountView />);
    const field = screen.getByLabelText("Display name");
    const save = screen.getByRole("button", { name: "Save" });
    expect(field).toHaveValue("Ada Lovelace");
    expect(save).toBeDisabled();
    await userEvent.type(field, "   ");
    expect(save).toBeDisabled();
    await userEvent.type(field, "!");
    expect(save).toBeEnabled();
  });

  test("a blank name shows the error and makes no API call", async () => {
    render(<AccountView />);
    const field = screen.getByLabelText("Display name");
    await userEvent.clear(field);
    await userEvent.type(field, "   ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a name (up to 40 characters)")).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(calls("PATCH /api/me/profile")).toHaveLength(0);
  });

  test("a name over 40 characters is rejected the same way", async () => {
    render(<AccountView />);
    const field = screen.getByLabelText("Display name");
    await userEvent.clear(field);
    await userEvent.type(field, "x".repeat(41));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a name (up to 40 characters)")).toBeInTheDocument();
    expect(calls("PATCH /api/me/profile")).toHaveLength(0);
  });

  test("saving sends the trimmed name, refreshes the user and says Saved", async () => {
    routes({
      "GET /api/me/share": { json: { code: "abc123", state: "on" } },
      "PATCH /api/me/profile": { json: { name: "Grace" } },
    });
    render(<AccountView />);
    const field = screen.getByLabelText("Display name");
    await userEvent.clear(field);
    await userEvent.type(field, "  Grace  ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Saved");
    const [, init] = calls("PATCH /api/me/profile")[0];
    expect(JSON.parse(init.body)).toEqual({ name: "Grace" });
    expect(refreshUser).toHaveBeenCalledTimes(1);
  });

  test("a failed save says so and does not refresh", async () => {
    routes({
      "GET /api/me/share": { json: { code: "abc123", state: "on" } },
      "PATCH /api/me/profile": { ok: false },
    });
    render(<AccountView />);
    await userEvent.type(screen.getByLabelText("Display name"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Couldn’t save your name. Try again.")).toBeInTheDocument();
    expect(refreshUser).not.toHaveBeenCalled();
  });
});

describe("sharing card", () => {
  beforeEach(() => set("signed-in", ada));

  test("the switch reflects enabled and the link is shown", async () => {
    render(<AccountView />);
    const toggle = await screen.findByRole("switch", { name: "Sharing" });
    expect(toggle).toBeChecked();
    expect(screen.getByLabelText("Link")).toHaveValue(`${window.location.origin}/c/abc123`);
  });

  test.each([
    ["on", true, "Anyone with the link can see your page"],
    ["new", false, "Turns on when you copy or share"],
    ["off", false, "Nobody can open your link"],
  ])("a link that is %s says so, as the share page does", async (state, on, note) => {
    routes({ "GET /api/me/share": { json: { code: "abc123", state } } });
    render(<AccountView />);
    const toggle = await screen.findByRole("switch", { name: "Sharing" });
    expect(toggle).toHaveAttribute("aria-checked", String(on));
    expect(toggle).toHaveAccessibleDescription(note);
    expect(screen.queryAllByLabelText("Link")).toHaveLength(on ? 1 : 0);
    expect(screen.queryAllByRole("button", { name: "Copy link" })).toHaveLength(on ? 1 : 0);
    expect(screen.queryAllByRole("button", { name: "Reset link" })).toHaveLength(state === "new" ? 0 : 1);
    expect(screen.getByRole("link", { name: "Choose what to share" })).toHaveAttribute("href", "/share");
  });

  test("turning the switch off asks first, then saves enabled false", async () => {
    routes({
      "GET /api/me/share": { json: { code: "abc123", state: "on" } },
      "PATCH /api/me/share": { json: { code: "abc123", state: "off" } },
    });
    render(<AccountView />);
    await userEvent.click(await screen.findByRole("switch", { name: "Sharing" }));
    const dialog = screen.getByRole("dialog", { name: "Turn off sharing?" });
    expect(calls("PATCH /api/me/share")).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole("button", { name: "Turn off" }));
    await waitFor(() => expect(screen.getByRole("switch")).not.toBeChecked());
    expect(JSON.parse(calls("PATCH /api/me/share")[0][1].body)).toEqual({ enabled: false });
  });

  test("a change that fails keeps the card and says so", async () => {
    routes({
      "GET /api/me/share": { json: { code: "abc123", state: "off" } },
      "PATCH /api/me/share": { ok: false },
    });
    render(<AccountView />);
    await userEvent.click(await screen.findByRole("switch", { name: "Sharing" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save that change. Try again.");
    expect(screen.getByRole("switch", { name: "Sharing" })).not.toBeChecked();
  });

  test("Reset link asks first, then shows the new link", async () => {
    routes({
      "GET /api/me/share": { json: { code: "abc123", state: "on" } },
      "POST /api/me/share/reset": { json: { code: "zzz999", state: "on" } },
    });
    render(<AccountView />);
    await userEvent.click(await screen.findByRole("button", { name: "Reset link" }));
    const dialog = screen.getByRole("dialog", { name: "Reset your link?" });
    expect(dialog).toHaveTextContent("Every link you’ve sent stops working for good.");
    expect(calls("POST /api/me/share/reset")).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole("button", { name: "Reset link" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Link")).toHaveValue(`${window.location.origin}/c/zzz999`),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("cancelling the reset leaves the link alone", async () => {
    render(<AccountView />);
    await userEvent.click(await screen.findByRole("button", { name: "Reset link" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(calls("POST /api/me/share/reset")).toHaveLength(0);
    expect(screen.getByLabelText("Link")).toHaveValue(`${window.location.origin}/c/abc123`);
  });

  test("Copy says so when the link was reset somewhere else", async () => {
    routes({
      "GET /api/me/share": { json: { code: "abc123", state: "on" } },
      "PATCH /api/me/share": { json: { code: "zzz999", state: "on" } },
    });
    render(<AccountView />);
    await userEvent.click(await screen.findByRole("button", { name: "Copy link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your link was reset, so the one you just used won’t open. Send this new one.");
    expect(JSON.parse(calls("PATCH /api/me/share")[0][1].body)).toEqual({ use: true });
    expect(screen.getByLabelText("Link")).toHaveValue(`${window.location.origin}/c/zzz999`);
  });

  test("Copy puts the link on the clipboard", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<AccountView />);
    await userEvent.click(await screen.findByRole("button", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/c/abc123`);
  });
});

describe("Google card", () => {
  test("shows the email and signs out to Home", async () => {
    set("signed-in", ada);
    render(<AccountView />);
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
    expect(screen.getByText("Your parks stay saved to your account.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });

  test("a failed sign-out shows a toast and stays on the page", async () => {
    signOut.mockRejectedValueOnce(new Error("refused"));
    set("signed-in", ada);
    render(<AccountView />);
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t sign out. Try again.", expect.anything()));
    expect(push).not.toHaveBeenCalled();
  });
});

describe("danger zone", () => {
  beforeEach(() => set("signed-in", ada));

  const openDialog = async () => {
    await userEvent.click(screen.getByRole("button", { name: "Delete account" }));
    return screen.getByRole("dialog");
  };

  test("the confirmation says what is removed and deletes nothing until confirmed", async () => {
    render(<AccountView />);
    const dialog = await openDialog();
    expect(within(dialog).getByText(/permanently removes your account and your saved parks/i)).toBeInTheDocument();
    expect(deleteAccount).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(deleteAccount).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("confirming deletes the account and lands on Home", async () => {
    render(<AccountView />);
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(deleteAccount).toHaveBeenCalledTimes(1);
  });

  test("never flashes the guest page on the way Home after deleting", async () => {
    deleteAccount.mockImplementation(async () => {
      set("guest");
    });
    render(<AccountView />);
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
    render(<AccountView />);
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    expect(await within(dialog).findByText("Sign in again to delete your account")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Sign in" }));
    expect(auth.signInWithGoogle).toHaveBeenCalledWith("/account");
  });

  test("any other failure is reported and can be retried", async () => {
    deleteAccount.mockRejectedValueOnce(new Error("network"));
    render(<AccountView />);
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    expect(await within(dialog).findByText("Couldn’t delete your account. Try again.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });
});
