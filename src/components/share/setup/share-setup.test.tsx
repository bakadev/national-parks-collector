import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SharePage from "@/app/share/page";
import { ShareSetup } from "@/components/share/setup/share-setup";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { WishlistProvider } from "@/components/wishlist/wishlist-context";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore, STORAGE_KEY } from "@/lib/collection/local-storage-store";
import type { VisitsValue } from "@/components/visits/visits-context";
import type { Feature } from "@/lib/share-card";
import type { Visit } from "@/lib/visits";
import { SHARE_NAME_KEY, sharePath, type Share } from "@/lib/share";

vi.mock("canvas-confetti", () => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  return { default: Object.assign(vi.fn(), { create: vi.fn(() => fire) }) };
});

const google = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: google }));

const GUEST = { status: "guest", ready: false, user: null };
const SAM = { status: "signed-in", ready: true, user: { id: "u1", name: "Sam", email: "sam@example.com", image: null } };
const account = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => account.value }));

const held = vi.hoisted(() => ({ value: {} as unknown }));
vi.mock("@/components/visits/visits-context", () => ({ useVisits: () => held.value }));

const visit = (id: string, date: [number, number, number], note = "", isPublic = false): Visit => ({
  id,
  year: date[0],
  month: date[1],
  day: date[2],
  note,
  public: isPublic,
});
const GOLD = visit("z1", [2022, 10, 14], "Gold cottonwoods", true);
const PRIVATE = visit("z2", [2014, 6, 21], "PRIVATE-7Q");
const reload = vi.fn(async () => {});
/** What the signed-in person has recorded. */
function recorded(visits: Record<string, Visit[]>, state: VisitsValue["state"] = "ready") {
  held.value = { state, shown: false, visitsFor: (slug: string) => visits[slug] ?? [], reload } satisfies Partial<VisitsValue>;
}

const UTAH = ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"];
const LINK = `${window.location.origin}/c/abcdefghij`;

type Reply = { status?: number; json?: unknown; wait?: Promise<unknown> };
/** The server: one share record, and a picture for every address. */
let record: Share;
let patches: Record<string, unknown>[];
let pictures: string[];
let previews: { url: string; body: string }[];
let onPatch: ((body: Record<string, unknown>) => Reply | undefined) | null;
let onPicture: ((url: string) => Reply | undefined) | null;

const reply = ({ status = 200, json }: Reply) => ({
  ok: status < 400,
  status,
  json: async () => json,
  blob: async () => new Blob(["jpeg"]),
});

async function server(url: string, init?: RequestInit) {
  if (url.startsWith("/api/me/share/image")) {
    pictures.push(url);
    const custom = onPicture?.(url) ?? {};
    await custom.wait;
    return { ...reply(custom), blob: async () => Object.assign(new Blob(["jpeg"]), { from: url }) };
  }
  if (url === "/api/share/preview") {
    previews.push({ url, body: String(init?.body) });
    const custom = onPicture?.(url) ?? {};
    return { ...reply(custom), blob: async () => Object.assign(new Blob(["jpeg"]), { from: url }) };
  }
  if (url === "/api/me/share/reset") {
    record = { ...record, code: "klmnopqrst" };
    return reply({ json: record });
  }
  if (init?.method === "PATCH") {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    patches.push(body);
    const custom = onPatch?.(body);
    await custom?.wait;
    if (custom && (custom.status || custom.json)) return reply(custom);
    if (body.use) record = { ...record, state: record.state === "off" ? "off" : "on" };
    if ("enabled" in body) record = { ...record, state: body.enabled ? "on" : "off" };
    if (body.show) record = { ...record, show: { ...record.show, ...(body.show as object) } };
    return reply({ json: record });
  }
  return reply({ json: record });
}

const writeText = vi.fn<(text: string) => Promise<void>>();
const share = vi.fn<(data: ShareData) => Promise<void>>();

function seed(slugs: string[]) {
  const parks = Object.fromEntries(
    slugs.map((s, i) => [s, { collectedAt: new Date(Date.UTC(2024, 0, 1 + i)).toISOString() }]),
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, parks }));
}

function open(initialFeature: Feature = { kind: "all" }) {
  return render(
    <CollectionProvider store={new LocalStorageStore()}>
      <WishlistProvider>
        <CelebrationProvider>
          <ShareSetup initialFeature={initialFeature} />
        </CelebrationProvider>
      </WishlistProvider>
    </CollectionProvider>,
  );
}

const button = (name: string | RegExp) => screen.findByRole("button", { name });
const radio = (name: string) => screen.findByRole("radio", { name });

let desktop: boolean;
beforeEach(() => {
  localStorage.clear();
  desktop = true;
  account.value = SAM;
  recorded({});
  reload.mockClear();
  record = { code: "abcdefghij", state: "on", show: { name: true, map: true, milestones: true, visits: false } };
  patches = [];
  pictures = [];
  previews = [];
  google.mockReset();
  onPatch = null;
  onPicture = null;
  writeText.mockReset().mockResolvedValue();
  share.mockReset().mockResolvedValue();
  vi.stubGlobal("matchMedia", () => ({ matches: desktop, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal("fetch", vi.fn(server));
  URL.createObjectURL = vi.fn((blob: Blob) => `blob:${(blob as Blob & { from?: string }).from ?? ""}`);
  URL.revokeObjectURL = vi.fn();
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  Object.defineProperty(navigator, "share", { configurable: true, value: share });
  seed([...UTAH, "acadia"]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("/share", () => {
  const page = async (search: Record<string, string>) =>
    render(
      <CollectionProvider store={new LocalStorageStore()}>
        <WishlistProvider>
          <CelebrationProvider>{await SharePage({ searchParams: Promise.resolve(search) })}</CelebrationProvider>
        </WishlistProvider>
      </CollectionProvider>,
    );

  it("is the setup page without `c`, and still says when a link can't be read", async () => {
    await page({});
    expect(await screen.findByRole("tab", { name: "In a message" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Share your collection" })).toBeInTheDocument();
    cleanup();
    await page({ c: "nope" });
    expect(screen.getByRole("heading", { level: 1, name: "This link doesn’t work" })).toBeInTheDocument();
    cleanup();
    await page({ c: "" });
    expect(screen.getByRole("heading", { level: 1, name: "This link doesn’t work" })).toBeInTheDocument();
  });

  it("opens with the feature in its address, or Everything when it isn't earned", async () => {
    await page({ f: "park-zion" });
    expect(await radio("Park")).toBeChecked();
    expect(await radio("Zion")).toBeChecked();
    cleanup();
    await page({ f: "park-yosemite" });
    expect(await radio("Everything")).toBeChecked();
  });
});

describe("choosing and previewing", () => {
  it("never turns sharing on", async () => {
    record.state = "new";
    const user = userEvent.setup();
    open();
    await user.click(await radio("Badge"));
    await user.click(await radio("State"));
    await user.click(await radio("Utah"));
    await user.click(await radio("Map"));
    await user.click(screen.getByRole("tab", { name: "Your page" }));
    await user.click(screen.getByRole("tab", { name: "Image" }));
    await user.click(await radio("Tall"));
    const download = await screen.findByRole("link", { name: "Download image" });
    expect(download).toHaveAttribute("href", expect.stringMatching(/f=state-ut&s=map&size=tall.*&download=1$/));
    expect(patches).toEqual([]);
    expect(screen.getByText("Copying or sharing turns your link on.")).toBeInTheDocument();
  });

  it("shows the real picture and the words that go with it", async () => {
    open({ kind: "park", slug: "zion" });
    const picture = await screen.findByRole("img", { name: "Zion, collected by Sam. 6 of 63 national parks" });
    expect(picture.getAttribute("src")).toMatch(/^blob:\/api\/me\/share\/image\?f=park-zion&size=card&n=6&k=/);
    expect(screen.getByText("Zion, collected by Sam")).toBeInTheDocument();
  });

  it("lists parks newest first, and names the styles for what is chosen", async () => {
    const user = userEvent.setup();
    open();
    expect(await radio("Patches")).toBeChecked();
    expect(await radio("Number")).toBeInTheDocument();
    await user.click(await radio("Park"));
    const strip = screen.getByRole("radiogroup", { name: "Park to show off" });
    expect(within(strip).getAllByRole("radio").map((r) => r.getAttribute("aria-label"))).toEqual([
      "Acadia",
      "Zion",
      "Capitol Reef",
      "Canyonlands",
      "Bryce Canyon",
      "Arches",
    ]);
    expect(await radio("Close-up")).toBeChecked();
    expect(await radio("Forest")).toBeInTheDocument();
  });

  it("remembers the choice within each kind while the page is open", async () => {
    const user = userEvent.setup();
    open();
    await user.click(await radio("Park"));
    await user.click(await radio("Zion"));
    await user.click(await radio("Everything"));
    await user.click(await radio("Park"));
    expect(await radio("Zion")).toBeChecked();
  });

  it("says why a kind can't be chosen", async () => {
    seed(["zion"]);
    open();
    const state = await radio("State");
    expect(state).toHaveAttribute("aria-disabled", "true");
    expect(state).toHaveAccessibleDescription("Finish a state to show it off");
  });

  it("shows the real page, view-only, and says what is on it", async () => {
    const user = userEvent.setup();
    record.show = { name: true, map: false, milestones: true, visits: false };
    const { container } = open();
    await user.click(await screen.findByRole("tab", { name: "Your page" }));
    expect(screen.getByText(/^Friends see your name, \d+ milestones and 6 patches\.$/)).toBeInTheDocument();
    const box = screen.getByRole("region", { name: "Preview of your shared page" });
    expect(box).toHaveAttribute("tabindex", "0");
    expect(box.querySelector("[inert]")).toHaveTextContent("Sam’s collection");
    expect(container.querySelector('[inert] section[aria-label="Map"]')).toBeNull();
  });
});

describe("pictures", () => {
  it("never lets a late picture replace the one chosen after it", async () => {
    let releaseA!: () => void;
    const slow = new Promise<void>((r) => (releaseA = r));
    onPicture = (url) => (url.includes("park-zion") ? { wait: slow } : undefined);
    const user = userEvent.setup();
    open({ kind: "park", slug: "zion" });
    await waitFor(() => expect(pictures.some((u) => u.includes("park-zion"))).toBe(true));
    await user.click(await radio("Acadia"));
    const picture = await screen.findByRole("img", { name: /^Acadia, collected by Sam/ });
    await waitFor(() => expect(picture.getAttribute("src")).toContain("park-acadia"));
    await act(async () => releaseA());
    expect(picture.getAttribute("src")).toContain("park-acadia");
  });

  it.each([
    ["waits for parks still being saved", 409],
    ["waits after asking for too many pictures", 429],
  ])("%s, then offers a retry", async (_name, notYet) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let status = notYet;
    onPicture = () => ({ status });
    open();
    await screen.findByRole("tab", { name: "In a message" });
    const main = () => pictures.filter((u) => u.startsWith("/api/me/share/image?size=card"));
    // The message picture and the first style's small one share an address.
    await act(() => vi.advanceTimersByTimeAsync(6 * 500 + 400));
    expect(main()).toHaveLength(2 * 7);
    status = 200;
    fireEvent.click(await button("Try again"));
    expect(await screen.findByRole("img", { name: /^Sam’s collection/ })).toBeInTheDocument();
  });
});

describe("copy and share", () => {
  it("copies the link at once and turns a new link on", async () => {
    record.state = "new";
    open({ kind: "park", slug: "zion" });
    fireEvent.click(await radio("Map"));
    const copy = await button("Copy link");
    fireEvent.click(copy);
    // Inside the click: browsers block a later copy.
    expect(writeText).toHaveBeenCalledWith(`${LINK}?f=park-zion&s=map`);
    expect(await button("Link copied")).toBeInTheDocument();
    expect(patches).toEqual([{ use: true }]);
    await waitFor(() => expect(screen.getByRole("switch", { name: "Sharing" })).toBeChecked());
  });

  it("says so when the link was copied but sharing didn't turn on, and retries", async () => {
    record.state = "new";
    onPatch = () => ({ status: 500 });
    open();
    fireEvent.click(await button("Copy link"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Link copied, but sharing didn’t turn on");
    onPatch = null;
    fireEvent.click(await button("Try again"));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Sharing" })).toBeChecked());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(patches).toEqual([{ use: true }, { use: true }]);
  });

  it("stays off when sharing was turned off somewhere else", async () => {
    open();
    const copy = await button("Copy link");
    record.state = "off";
    fireEvent.click(copy);
    expect(await button("Turn on sharing")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Sharing is off. Nobody can open your link.");
    expect(screen.queryByRole("button", { name: /Copy link|Link copied/ })).toBeNull();
  });

  it.each(["Copy link", "Share"])("says so when the link was reset somewhere else before %s", async (name) => {
    open();
    const send = await button(name);
    record.code = "zyxwvutsrq";
    fireEvent.click(send);
    expect(await screen.findByRole("alert")).toHaveTextContent("Your link was reset, so the one you just used won’t open. Send this new one.");
    expect(screen.getByRole("textbox", { name: "Link" })).toHaveValue(`${window.location.origin}/c/zyxwvutsrq`);
    // Sending the new one settles it.
    fireEvent.click(await button("Copy link"));
    expect(writeText).toHaveBeenLastCalledWith(`${window.location.origin}/c/zyxwvutsrq`);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("does not warn after a reset made here", async () => {
    const user = userEvent.setup();
    open();
    await user.click(await button("Reset link"));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reset link" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Link" })).not.toHaveValue(LINK));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([["desktop", true], ["phone", false]])("puts the link in reach when copying is blocked (%s)", async (_n, wide) => {
    desktop = wide;
    record.state = "new";
    writeText.mockRejectedValue(new Error("blocked"));
    open();
    fireEvent.click(await button("Copy link"));
    const field = screen.getByRole("textbox", { name: "Link" });
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveValue(LINK);
    expect(patches).toEqual([{ use: true }]);
  });

  it("opens the device's share menu, and cancelling it leaves sharing on", async () => {
    record.state = "new";
    share.mockRejectedValue(new DOMException("cancelled", "AbortError"));
    open({ kind: "park", slug: "zion" });
    fireEvent.click(await button("Share"));
    expect(share).toHaveBeenCalledWith({ title: "Zion, collected by Sam", url: `${LINK}?f=park-zion` });
    await waitFor(() => expect(screen.getByRole("switch", { name: "Sharing" })).toBeChecked());
    expect(patches).toEqual([{ use: true }]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("has only Copy where the browser has no share menu", async () => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
    open();
    expect(await button("Copy link")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
  });
});

describe("preview", () => {
  it("sits between Copy link and Share, and opens the whole page without turning sharing on", async () => {
    record.state = "new";
    const user = userEvent.setup();
    open();
    const preview = await button("Preview");
    expect(within(preview.parentElement!).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Copy link",
      "Preview",
      "Share",
    ]);
    await user.click(preview);
    const dialog = await screen.findByRole("dialog", { name: "Preview" });
    expect(dialog).toHaveTextContent("Friends see your name, map");
    expect(within(dialog).getByText("Sam’s collection")).toBeInTheDocument();
    expect(within(dialog).getByRole("region", { name: "Preview of your shared page" })).toBeInTheDocument();
    expect(patches).toEqual([]);
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(preview).toHaveFocus();
  });

  it("is there for guests too", async () => {
    account.value = GUEST;
    open();
    fireEvent.click(await button("Preview"));
    expect(await screen.findByRole("dialog", { name: "Preview" })).toBeInTheDocument();
  });
});

describe("the name friends see", () => {
  const refreshUser = vi.fn(async () => {});
  let saved: unknown[];
  let ok: boolean;
  beforeEach(() => {
    saved = [];
    ok = true;
    refreshUser.mockClear();
    account.value = { ...SAM, refreshUser };
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        if (url !== "/api/me/profile") return server(url, init);
        saved.push(JSON.parse(String(init?.body)));
        return Promise.resolve(new Response("{}", { status: ok ? 200 : 500 }));
      }),
    );
  });
  const edit = async (text: string) => {
    const user = userEvent.setup();
    open();
    await user.click(await button("Edit your name"));
    const field = screen.getByRole("textbox", { name: "Your name" });
    expect(field).toHaveValue("Sam");
    expect(field).toHaveFocus();
    await user.clear(field);
    await user.type(field, text);
    return user;
  };

  it("is changed here, trimmed, and the page picks it up", async () => {
    const user = await edit("  Grace ");
    await user.click(await button("Save"));
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Your name" })).toBeNull());
    expect(saved).toEqual([{ name: "Grace" }]);
    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(await button("Edit your name")).toHaveFocus();
  });

  it.each([["blank", "   "], ["over 40 characters", "x".repeat(41)]])("refuses a name that is %s", async (_n, text) => {
    const user = await edit(text);
    await user.click(await button("Save"));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a name (up to 40 characters)");
    expect(screen.getByRole("textbox", { name: "Your name" })).toHaveAttribute("aria-invalid", "true");
    expect(saved).toEqual([]);
  });

  it("keeps what was typed when saving fails", async () => {
    ok = false;
    const user = await edit("Grace");
    await user.click(await button("Save"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save your name. Try again.");
    expect(screen.getByRole("textbox", { name: "Your name" })).toHaveValue("Grace");
    expect(refreshUser).not.toHaveBeenCalled();
  });

  it("Escape and Cancel leave the name alone", async () => {
    const user = await edit("Grace");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox", { name: "Your name" })).toBeNull();
    await user.click(await button("Edit your name"));
    expect(screen.getByRole("textbox", { name: "Your name" })).toHaveValue("Sam");
    await user.click(await button("Cancel"));
    expect(saved).toEqual([]);
  });
});

describe("control", () => {
  it("asks before turning off, and turns back on in one tap", async () => {
    const user = userEvent.setup();
    open();
    const toggle = await screen.findByRole("switch", { name: "Sharing" });
    await user.click(toggle);
    const dialog = await screen.findByRole("dialog", { name: "Turn off sharing?" });
    expect(dialog).toHaveTextContent(
      "Every link you’ve sent stops working. Turn sharing back on and the same links work again.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(patches).toEqual([]);
    await user.click(await screen.findByRole("switch", { name: "Sharing" }));
    await user.click(await button("Turn off"));
    await user.click(await button("Turn on sharing"));
    expect(await button("Copy link")).toBeInTheDocument();
    expect(patches).toEqual([{ enabled: false }, { enabled: true }]);
  });

  it("asks before resetting, then uses the new link", async () => {
    const user = userEvent.setup();
    open();
    await user.click(await button("Reset link"));
    const dialog = await screen.findByRole("dialog", { name: "Reset your link?" });
    expect(dialog).toHaveTextContent("Every link you’ve sent stops working for good. You’ll get a new one to share.");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("textbox", { name: "Link" })).toHaveValue(LINK);
    await user.click(await button("Reset link"));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reset link" }));
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Link" })).toHaveValue(`${window.location.origin}/c/klmnopqrst`),
    );
  });

  it("puts a switch back when saving fails, and says so", async () => {
    onPatch = () => ({ status: 500 });
    open();
    const name = await screen.findByRole("switch", { name: "Your name" });
    fireEvent.click(name);
    expect(name).not.toBeChecked();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save that change. Try again.");
    expect(name).toBeChecked();
  });

  it("ends on the last of two quick taps", async () => {
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    onPatch = () => (patches.length === 1 ? { wait: slow } : undefined);
    open();
    const map = await screen.findByRole("switch", { name: "Map" });
    fireEvent.click(map);
    fireEvent.click(map);
    expect(map).toBeChecked();
    await act(async () => release());
    await waitFor(() => expect(patches).toEqual([{ show: { map: false } }, { show: { map: true } }]));
    await waitFor(() => expect(record.show.map).toBe(true));
    expect(map).toBeChecked();
  });

  it("drops a hidden name from the words and redraws the picture", async () => {
    open();
    await screen.findByRole("img", { name: /^Sam’s collection/ });
    fireEvent.click(await screen.findByRole("switch", { name: "Your name" }));
    expect(await screen.findByRole("img", { name: /^A national parks collection/ })).toBeInTheDocument();
    const keys = () => new Set(pictures.map((u) => /k=([^&]+)/.exec(u)![1]));
    await waitFor(() => expect(keys().size).toBe(2));
  });
});

describe("visits on the page", () => {
  const toggle = () => screen.findByRole("switch", { name: "Visit counts and dates" });
  const openPage = async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole("tab", { name: "Your page" }));
    return { user, page: screen.getByRole("region", { name: "Preview of your shared page" }) };
  };

  it("starts off, says how much of a date friends see, and tells the rest of the app once saved", async () => {
    open();
    expect(await toggle()).not.toBeChecked();
    expect(await toggle()).toHaveAccessibleDescription("Friends see the month and year at most");
    fireEvent.click(await toggle());
    expect(await toggle()).toBeChecked();
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(record.show.visits).toBe(true);
    expect(patches).toEqual([{ show: { visits: true } }]);
  });

  it("goes back when saving fails", async () => {
    onPatch = () => ({ status: 500 });
    open();
    fireEvent.click(await toggle());
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save that change. Try again.");
    expect(await toggle()).not.toBeChecked();
  });

  it("lists the public notes, each a way to its park", async () => {
    recorded({ zion: [GOLD, PRIVATE], acadia: [visit("a", [2021, 9, 3], "Sunrise", true)] });
    open();
    expect(await screen.findByText("2 public notes")).toBeInTheDocument();
    expect(screen.getByText("Choose these one by one in your collection")).toBeInTheDocument();
    const list = within(screen.getByRole("list", { name: "Public notes" }));
    expect(list.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Acadia, September 3, 2021", "/collection?park=acadia"],
      ["Zion, October 14, 2022", "/collection?park=zion"],
    ]);
  });

  it("counts one, and says where to choose when there are none", async () => {
    recorded({ zion: [GOLD] });
    open();
    expect(await screen.findByText("1 public note")).toBeInTheDocument();
    cleanup();
    recorded({ zion: [PRIVATE] });
    open();
    expect(await screen.findByText("No public notes")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your collection" })).toHaveAttribute("href", "/collection");
  });

  it("previews exactly what friends get, on the page and at full size", async () => {
    recorded({ zion: [GOLD, PRIVATE], acadia: [visit("a", [2021, 9, 3])] });
    const { user, page } = await openPage();
    expect(page).toHaveTextContent("Gold cottonwoods");
    expect(page).not.toHaveTextContent(/2022|visits?, |PRIVATE-7Q/);
    expect(screen.getByText(/6 patches and 1 public note\.$/)).toBeInTheDocument();

    fireEvent.click(await toggle());
    for (const text of ["2 visits, first in 2014", "October 2022", "1 visit, in 2021"]) expect(page).toHaveTextContent(text);
    expect(page).not.toHaveTextContent(/October 14|PRIVATE-7Q/);
    expect(screen.getByText(/6 patches, visits to 2 parks and 1 public note\.$/)).toBeInTheDocument();

    await user.click(await button("Preview"));
    const dialog = await screen.findByRole("dialog", { name: "Preview" });
    expect(dialog).toHaveTextContent("2 visits, first in 2014");
    expect(dialog).not.toHaveTextContent("PRIVATE-7Q");
  });

  it("never says there are none before it knows", async () => {
    recorded({}, "loading");
    await openPage();
    expect(screen.getByText("Loading your visits…")).toBeInTheDocument();
    expect(screen.queryByText("No public notes")).toBeNull();
    cleanup();
    recorded({}, "failed");
    const { user } = await openPage();
    expect(screen.queryByText("No public notes")).toBeNull();
    const said = "Couldn’t load your visits, so they’re missing from this preview.";
    expect(screen.getByText(said)).toBeInTheDocument();
    expect(screen.getByText("Couldn’t load your notes")).toBeInTheDocument();
    const again = screen.getAllByRole("button", { name: "Try again" });
    expect(again).toHaveLength(2); // beside the preview, and in the notes row
    await user.click(again[0]);
    expect(reload).toHaveBeenCalled();
    await user.click(await button("Preview"));
    expect(await screen.findByRole("dialog", { name: "Preview" })).toHaveTextContent(said);
  });

  it("isn't offered to a guest", async () => {
    account.value = GUEST;
    recorded({}, "off");
    const { page } = await openPage();
    expect(screen.queryByRole("switch", { name: "Visit counts and dates" })).toBeNull();
    expect(screen.queryByText(/public note|your visits/)).toBeNull();
    expect(page.querySelectorAll("h2")).not.toHaveLength(0);
    expect(page).not.toHaveTextContent("Visits");
  });
});

describe("loading", () => {
  it("holds the space until the account's parks have loaded", async () => {
    localStorage.clear();
    account.value = { ...SAM, ready: false };
    open();
    await act(async () => {});
    expect(screen.queryByText("Nothing to share yet")).toBeNull();
    expect(pictures).toEqual([]);
  });

  it("offers a retry when the link can't be loaded", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(reply({ status: 500 }) as unknown as Response);
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load your link.");
    fireEvent.click(await button("Try again"));
    expect(await button("Copy link")).toBeInTheDocument();
  });
});

describe("guests", () => {
  beforeEach(() => {
    account.value = GUEST;
  });
  const mine = [...UTAH, "acadia"];
  const guestLink = (name = "") => `${window.location.origin}${sharePath(mine, name)}`;

  it("have a name, both previews, and Copy and Share for a snapshot link", async () => {
    localStorage.setItem(SHARE_NAME_KEY, "Rae");
    open();
    expect(await screen.findByRole("textbox", { name: /^Your name/ })).toHaveValue("Rae");
    expect(await screen.findByRole("img", { name: "Rae’s collection. 6 of 63 national parks" })).toBeInTheDocument();
    expect(screen.getByText("A snapshot of today. Parks you add later need a new link.")).toBeInTheDocument();
    fireEvent.click(await button("Copy link"));
    expect(writeText).toHaveBeenCalledWith(guestLink("Rae"));
    fireEvent.click(await button("Share"));
    expect(share).toHaveBeenCalledWith({ title: "Rae’s collection", url: guestLink("Rae") });
    // Not before the copy: setup() puts its own clipboard in place of ours.
    await userEvent.setup().click(screen.getByRole("tab", { name: "Your page" }));
    expect(screen.getByRole("region", { name: "Preview of your shared page" })).toHaveTextContent("Rae’s collection");
    // Nothing of theirs goes near an account's link.
    expect(vi.mocked(fetch).mock.calls.every(([url]) => url === "/api/share/preview")).toBe(true);
  });

  it("send the preview in the request body, once typing pauses, and never in an address", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open();
    const name = await screen.findByRole("textbox", { name: /^Your name/ });
    await waitFor(() => expect(previews).toHaveLength(1));
    for (const value of ["R", "Ra", "Rae"]) {
      fireEvent.change(name, { target: { value } });
      await act(() => vi.advanceTimersByTimeAsync(200));
    }
    expect(previews).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(previews).toHaveLength(2);
    expect(JSON.parse(previews[1].body)).toEqual({ parks: [...mine].sort(), name: "Rae" });
    expect(previews.every((p) => p.url === "/api/share/preview")).toBe(true);
    expect(localStorage.getItem(SHARE_NAME_KEY)).toBe("Rae");
  });

  it.each(["Park", "Badge", "State", "Image"])("are asked to sign up for %s", async (what) => {
    const user = userEvent.setup();
    open();
    await user.click(await button(`${what}, sign up to use`));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("the parks you’ve collected come with you");
    await user.click(within(dialog).getByRole("button", { name: "Continue with Google" }));
    expect(google).toHaveBeenCalledOnce();
  });

  it("always show off everything", async () => {
    open({ kind: "park", slug: "zion" });
    expect(await screen.findByRole("img", { name: /^A national parks collection/ })).toBeInTheDocument();
    fireEvent.click(await button("Copy link"));
    expect(writeText).toHaveBeenCalledWith(guestLink());
  });

  it("can copy by hand when copying is blocked", async () => {
    writeText.mockRejectedValue(new Error("blocked"));
    open();
    fireEvent.click(await button("Copy link"));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Link" })).toHaveFocus());
  });
});

describe("nothing collected", () => {
  beforeEach(() => localStorage.clear());

  it.each([
    ["a guest", GUEST],
    ["someone signed in", SAM],
  ])("invites %s to the map, and draws nothing", async (_n, who) => {
    account.value = who;
    record.state = "new";
    open();
    expect(await screen.findByRole("heading", { level: 1, name: "Nothing to share yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the map" })).toHaveAttribute("href", "/");
    expect([...pictures, ...previews]).toEqual([]);
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("still lets someone turn off a link that is on", async () => {
    open();
    expect(await screen.findByRole("switch", { name: "Sharing" })).toBeChecked();
    expect(screen.getByRole("heading", { level: 1, name: "Nothing to share yet" })).toBeInTheDocument();
  });

  it("keeps the switch there after turning it off", async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole("switch", { name: "Sharing" }));
    await user.click(await button("Turn off"));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Sharing" })).not.toBeChecked());
  });
});

describe("while the session is loading", () => {
  it("shows neither page and asks for nothing", async () => {
    account.value = { status: "loading", ready: false, user: null };
    open();
    await act(async () => {});
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
