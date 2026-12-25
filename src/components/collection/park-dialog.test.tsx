import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import type { VisitsValue } from "@/components/visits/visits-context";
import { AccountApiError } from "@/lib/collection/account-api";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import { sortVisits, type Visit } from "@/lib/visits";
import { ParkDialog } from "./park-dialog";

const { account, held, signIn } = vi.hoisted(() => ({
  account: { value: { status: "signed-in", ready: true } },
  held: { value: {} as unknown },
  signIn: vi.fn(),
}));
vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => account.value }));
vi.mock("@/components/visits/visits-context", () => ({ useVisits: () => held.value }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: signIn }));

const GOLD: Visit = { id: "a", year: 2022, month: 10, day: 14, note: "Gold cottonwoods\n<b>all</b> the way", public: false };
const RAIN: Visit = { id: "b", year: 2019, month: 4, day: null, note: "", public: false };
const FIRST: Visit = { id: "c", year: 2014, month: null, day: null, note: "", public: false };

let desktop = true;
let visits: { state: VisitsValue["state"]; shown: boolean; add: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn>; reload: ReturnType<typeof vi.fn> };
let list: Visit[];

beforeEach(() => {
  // Only the date is faked, so user-event's own timers still run.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 24, 12) });
  desktop = true;
  account.value = { status: "signed-in", ready: true };
  signIn.mockReset();
  visits = { state: "ready", shown: false, add: vi.fn(async () => {}), update: vi.fn(async () => {}), remove: vi.fn(async () => {}), reload: vi.fn() };
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (media: string) => ({ matches: desktop, media, addEventListener() {}, removeEventListener() {} }),
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function show(start: Visit[] = [GOLD, RAIN, FIRST], slug = "zion") {
  list = start;
  held.value = { ...visits, visitsFor: (s: string) => (s === "zion" ? sortVisits(list) : []) };
  const store = new LocalStorageStore(null);
  store.setCollected("zion", true);
  const onClose = vi.fn();
  function Page() {
    const [open, setOpen] = useState<string | null>(slug);
    return (
      <CollectionProvider store={store}>
        <CelebrationProvider>
          <button type="button" data-park-link="zion">
            Zion patch
          </button>
          <ParkDialog slug={open} onClose={() => (onClose(), setOpen(null))} onReopen={setOpen} />
        </CelebrationProvider>
      </CollectionProvider>
    );
  }
  const view = render(<Page />);
  return { ...view, onClose, store, user: userEvent.setup() };
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole("combobox", { name: label }));
  await user.click(await screen.findByRole("option", { name: option }));
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
}

describe("opening", () => {
  it.each([true, false])("shows the park and its visits, newest first (desktop: %s)", (wide) => {
    desktop = wide;
    show();
    const dialog = screen.getByRole("dialog", { name: "Zion" });
    expect(within(dialog).getByText("3 visits, first in 2014")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("listitem").map((li) => within(li).getByRole("heading").textContent)).toEqual([
      "October 14, 2022",
      "April 2019",
      "2014",
    ]);
    // Notes are plain text: line breaks kept, tags shown as typed.
    const note = screen.getByText(/Gold cottonwoods/);
    expect(note.textContent).toBe(GOLD.note);
    expect(note).toHaveClass("whitespace-pre-line");
  });

  it.each(["nowhere", "acadia"])("opens nothing for %s, and tidies the address", async (slug) => {
    const { onClose } = show([], slug);
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("waits for the account's parks before deciding", () => {
    account.value = { status: "signed-in", ready: false };
    expect(show([], "acadia").onClose).not.toHaveBeenCalled();
  });

  it("returns focus to the patch", async () => {
    const { user } = show();
    await user.click(button("Close"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(button("Zion patch")).toHaveFocus();
  });
});

describe("before the visits are known", () => {
  it("says it is loading, never that there are none", () => {
    visits.state = "loading";
    show([]);
    expect(screen.getByText("Loading your visits…")).toBeInTheDocument();
    expect(screen.queryByText("No visits recorded")).toBeNull();
  });

  it("says when they didn't load, and tries again", async () => {
    visits.state = "failed";
    const { user } = show([]);
    expect(screen.getByText("Couldn’t load your visits.")).toBeInTheDocument();
    expect(screen.queryByText("No visits recorded")).toBeNull();
    await user.click(button("Try again"));
    expect(visits.reload).toHaveBeenCalled();
  });

  it("says plainly when there are none", () => {
    show([]);
    expect(screen.getByText("No visits recorded")).toBeInTheDocument();
  });
});

describe("adding a visit", () => {
  it("starts at today, and saves the date and note", async () => {
    const { user } = show([]);
    await user.click(button("Add a visit"));
    expect(screen.getByRole("radio", { name: "Exact day" })).toBeChecked();
    // The button just pressed is gone, so focus moves into the form.
    expect(screen.getByRole("heading", { name: "New visit" })).toHaveFocus();
    for (const [label, value] of [["Month", "December"], ["Day", "24"], ["Year", "2026"]]) {
      expect(screen.getByRole("combobox", { name: label })).toHaveTextContent(value);
    }
    await choose(user, "Year", "2022");
    await choose(user, "Month", "October");
    await choose(user, "Day", "14");
    await user.type(screen.getByLabelText("Note (optional)"), "Gold{enter}leaves");
    await user.click(button("Save visit"));
    expect(visits.add).toHaveBeenCalledWith("zion", { year: 2022, month: 10, day: 14, note: "Gold\nleaves", public: false });
    await waitFor(() => expect(button("Add a visit")).toHaveFocus());
  });

  it("asks only for as much of the date as is remembered, and keeps the rest in case", async () => {
    const { user } = show([]);
    await user.click(button("Add a visit"));
    await user.click(screen.getByRole("radio", { name: "Year" }));
    expect(screen.queryByLabelText("Month")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Month" }));
    expect(screen.queryByLabelText("Day")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Month" })).toHaveTextContent("December");
    await user.click(button("Save visit"));
    expect(visits.add).toHaveBeenCalledWith("zion", { year: 2026, month: 12, day: null, note: "", public: false });
  });

  it("offers only days the month has", async () => {
    const { user } = show([]);
    await user.click(button("Add a visit"));
    await choose(user, "Day", "31");
    await choose(user, "Year", "2023");
    await choose(user, "Month", "February");
    const day = screen.getByRole("combobox", { name: "Day" });
    expect(day).toHaveTextContent("28");
    await user.click(day);
    expect(await screen.findAllByRole("option")).toHaveLength(28);
  });

  it("won't send a date that hasn't happened", async () => {
    const { user } = show([]);
    await user.click(button("Add a visit"));
    await choose(user, "Day", "25");
    await user.click(button("Save visit"));
    expect(screen.getByRole("alert")).toHaveTextContent("That date hasn’t happened yet.");
    expect(visits.add).not.toHaveBeenCalled();
  });

  it("counts a long note, and won't send one that's too long", async () => {
    const { user } = show([]);
    await user.click(button("Add a visit"));
    const note = screen.getByLabelText("Note (optional)");
    await user.click(note);
    await user.paste("a".repeat(399));
    expect(screen.queryByText(/\/ 500/)).toBeNull();
    await user.paste("aa");
    expect(screen.getByText("401 / 500")).toBeInTheDocument();
    await user.paste("a".repeat(100));
    await user.click(button("Save visit"));
    expect(screen.getByRole("alert")).toHaveTextContent("Notes can be up to 500 characters.");
    expect(visits.add).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("offline"), "Couldn’t save this visit. Try again."],
    [new AccountApiError(409, "full"), "You’ve reached 200 visits for this park."],
    [new AccountApiError(401, "signed-out"), "You’re signed out. Copy your note, then sign in to save it."],
  ])("keeps everything typed when saving fails: %s", async (error, message) => {
    visits.add.mockRejectedValueOnce(error);
    const { user } = show([]);
    await user.click(button("Add a visit"));
    await user.type(screen.getByLabelText("Note (optional)"), "Long story");
    await user.click(button("Save visit"));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Note (optional)")).toHaveValue("Long story");
    await user.click(button("Save visit"));
    expect(visits.add).toHaveBeenCalledTimes(2);
  });

  it("can't be sent twice", async () => {
    let done!: () => void;
    visits.add.mockReturnValue(new Promise<void>((r) => (done = r)));
    const { user } = show([]);
    await user.click(button("Add a visit"));
    await user.click(button("Save visit"));
    expect(button("Saving…")).toBeDisabled();
    await act(async () => done());
    expect(button("Add a visit")).toBeInTheDocument();
  });

  it("stays open with its text if the account's parks go away meanwhile", async () => {
    const { user, store, onClose } = show([]);
    await user.click(button("Add a visit"));
    await user.type(screen.getByLabelText("Note (optional)"), "Long story");
    act(() => store.setCollected("zion", false));
    expect(screen.getByLabelText("Note (optional)")).toHaveValue("Long story");
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("leaving with something unsaved", () => {
  it.each([
    ["Close", (user: ReturnType<typeof userEvent.setup>) => user.click(button("Close"))],
    ["Escape", (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}")],
  ])("%s asks first", async (_, leave) => {
    const { user, onClose } = show([]);
    await user.click(button("Add a visit"));
    await user.type(screen.getByLabelText("Note (optional)"), "Long story");
    await leave(user);
    await screen.findByRole("dialog", { name: "Discard this visit?" });
    expect(onClose).not.toHaveBeenCalled();
    await user.click(button("Keep writing"));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Discard this visit?" })).toBeNull());
    expect(screen.getByLabelText("Note (optional)")).toHaveValue("Long story");
    await leave(user);
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("Cancel asks too, and then goes back to the list", async () => {
    const { user, onClose } = show();
    await user.click(button("Edit October 14, 2022"));
    await user.type(screen.getByLabelText("Note (optional)"), "!");
    await user.click(button("Cancel"));
    await screen.findByRole("dialog", { name: "Discard your changes?" });
    await user.click(button("Discard"));
    await waitFor(() => expect(button("Add a visit")).toBeInTheDocument());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("an untouched form just goes", async () => {
    const { user } = show();
    await user.click(button("Add a visit"));
    await user.click(button("Cancel"));
    expect(button("Add a visit")).toBeInTheDocument();
  });
});

describe("changing visits", () => {
  it("edits one from its own date and note", async () => {
    const { user } = show();
    await user.click(button("Edit April 2019"));
    expect(screen.getByRole("radio", { name: "Month" })).toBeChecked();
    // It is in the form, so not in the list as well.
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("combobox", { name: "Month" })).toHaveTextContent("April");
    await user.type(screen.getByLabelText("Note (optional)"), "Rain");
    await user.click(button("Save visit"));
    expect(visits.update).toHaveBeenCalledWith("b", { year: 2019, month: 4, day: null, note: "Rain", public: false });
  });

  it("deletes one without a note at once", async () => {
    const { user } = show();
    await user.click(button("Delete April 2019"));
    expect(visits.remove).toHaveBeenCalledWith("b");
  });

  it("asks before deleting a note", async () => {
    const { user } = show();
    await user.click(button("Delete October 14, 2022"));
    await screen.findByRole("dialog", { name: "Delete this visit?" });
    expect(visits.remove).not.toHaveBeenCalled();
    await user.click(button("Delete visit"));
    expect(visits.remove).toHaveBeenCalledWith("a");
  });

  it("says when a delete didn't work", async () => {
    visits.remove.mockRejectedValueOnce(new Error("offline"));
    const { user } = show();
    await user.click(button("Delete 2014"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t delete that visit. Try again.");
  });
});

describe("who can see a note", () => {
  const toggle = (date: string) => screen.getByRole("switch", { name: `Show the note from ${date} on my shared page` });
  const inForm = () => screen.getByRole("switch", { name: "Show on my shared page" });
  const PUBLIC: Visit = { ...GOLD, public: true };

  it("is said beside every note, and there is nothing to say without one", () => {
    show([PUBLIC, { ...RAIN, note: "Wet" }, FIRST]);
    expect(screen.getAllByRole("switch")).toHaveLength(2);
    expect(toggle("October 14, 2022")).toBeChecked();
    expect(screen.getByText("On my shared page")).toBeInTheDocument();
    expect(toggle("April 2019")).not.toBeChecked();
    expect(screen.getByText("Only you can see this")).toBeInTheDocument();
  });

  it("saves the note as it is shown here, so what goes public is what was read", async () => {
    const { user } = show([GOLD]);
    await user.click(toggle("October 14, 2022"));
    expect(visits.update).toHaveBeenCalledWith("a", { year: 2022, month: 10, day: 14, note: GOLD.note, public: true });
  });

  it("can't be published by tapping the words that say it is private", async () => {
    const { user } = show([GOLD]);
    await user.click(screen.getByText("Only you can see this"));
    expect(visits.update).not.toHaveBeenCalled();
  });

  it("can be taken back", async () => {
    const { user } = show([PUBLIC]);
    await user.click(toggle("October 14, 2022"));
    expect(visits.update).toHaveBeenCalledWith("a", expect.objectContaining({ public: false }));
  });

  it("goes back and says so when saving fails", async () => {
    visits.update.mockRejectedValueOnce(new Error("offline"));
    const { user } = show([GOLD]);
    await user.click(toggle("October 14, 2022"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save that change. Try again.");
    expect(toggle("October 14, 2022")).not.toBeChecked();
  });

  it("starts private in a new visit, and needs a note first", async () => {
    const { user } = show([]);
    await user.click(button("Add a visit"));
    expect(inForm()).not.toBeChecked();
    expect(inForm()).toHaveAttribute("aria-disabled", "true");
    const note = screen.getByLabelText("Note (optional)");
    await user.type(note, "Gold");
    expect(screen.getByText("Only you can see this.")).toBeInTheDocument();
    await user.click(inForm());
    expect(inForm()).toBeChecked();
    expect(screen.getByText("Anyone with your link can see this.")).toBeInTheDocument();

    // A cleared note takes the choice with it: what is written next is a new note.
    await user.clear(note);
    await user.type(note, "New");
    expect(inForm()).not.toBeChecked();
    await user.click(inForm());
    await user.click(button("Save visit"));
    expect(visits.add).toHaveBeenCalledWith("zion", expect.objectContaining({ note: "New", public: true }));
  });

  it("stays as it is when a public note is edited, unless switched off", async () => {
    const { user } = show([PUBLIC]);
    await user.click(button("Edit October 14, 2022"));
    expect(inForm()).toBeChecked();
    await user.type(screen.getByLabelText("Note (optional)"), "!");
    await user.click(button("Save visit"));
    expect(visits.update).toHaveBeenLastCalledWith("a", expect.objectContaining({ note: `${GOLD.note}!`, public: "keep" }));

    await user.click(await screen.findByRole("button", { name: "Edit October 14, 2022" }));
    await user.click(inForm());
    await user.click(button("Save visit"));
    expect(visits.update).toHaveBeenLastCalledWith("a", expect.objectContaining({ public: false }));
  });

  it("counts as a change of its own", async () => {
    const { user } = show([PUBLIC]);
    await user.click(button("Edit October 14, 2022"));
    await user.click(inForm());
    await user.click(button("Close"));
    expect(await screen.findByRole("dialog", { name: "Discard your changes?" })).toBeInTheDocument();
  });

  it("is only for reading while a visit is being written", async () => {
    const { user } = show([PUBLIC, RAIN]);
    await user.click(button("Add a visit"));
    expect(screen.getAllByRole("switch")).toEqual([inForm()]);
    expect(screen.getByText("On my shared page")).toBeInTheDocument();
  });

  it.each([true, false])("the form says when the visit itself will show (%s)", async (shown) => {
    visits.shown = shown;
    const { user } = show([]);
    await user.click(button("Add a visit"));
    expect(screen.queryAllByText("Your shared page shows your visits, with month and year at most.")).toHaveLength(shown ? 1 : 0);
  });
});

describe("the rest of the window", () => {
  it("ends with Remove, then sharing this park and its page as icons that say what they are on hover", async () => {
    const { user } = show();
    const share = screen.getByRole("link", { name: "Share this park" });
    const page = screen.getByRole("link", { name: "View Zion park page" });
    expect(share).toHaveAttribute("href", "/share?f=park-zion");
    expect(page).toHaveAttribute("href", "/parks/zion");
    const inOrder = [button("Remove from collection"), share, page];
    for (let i = 1; i < inOrder.length; i++) {
      expect(inOrder[i - 1].compareDocumentPosition(inOrder[i])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
    await user.hover(share);
    await waitFor(() => expect(document.querySelector("[data-slot=tooltip-content]")).toHaveTextContent("Share this park"));
  });

  it("closes, then removes the park, asking about its visits", async () => {
    const { user, onClose, store } = show();
    await user.click(button("Remove from collection"));
    expect(onClose).toHaveBeenCalled();
    await screen.findByRole("dialog", { name: "Remove Zion?" });
    expect(screen.queryByRole("dialog", { name: "Zion" })).toBeNull();
    await user.click(button("Remove park"));
    expect(store.getSnapshot().parks).toEqual({});
  });

  it("invites a guest instead", async () => {
    account.value = { status: "guest", ready: false };
    visits.state = "off";
    const { user } = show([]);
    expect(screen.getByRole("heading", { name: "Remember every trip" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add a visit" })).toBeNull();
    expect(screen.queryByText("No visits recorded")).toBeNull();
    expect(screen.getByText("Keep notes that stay private unless you share them")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Share this park" })).toBeNull();
    expect(screen.getByRole("link", { name: "View Zion park page" })).toBeInTheDocument();
    await user.click(button("Continue with Google"));
    expect(signIn).toHaveBeenCalled();
  });
});
