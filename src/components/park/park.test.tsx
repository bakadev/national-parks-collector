import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ParkNotFound from "@/app/parks/[slug]/not-found";
import ParkPage, { generateMetadata, generateStaticParams } from "@/app/parks/[slug]/page";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { ParkHeader } from "@/components/park/park-header";
import { ParkLiveSections } from "@/components/park/park-live-sections";
import { WishlistProvider } from "@/components/wishlist/wishlist-context";
import { getPark } from "@/lib/parks";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import { getParkAlerts, getParkDetails, getParkVideos } from "@/lib/nps/client";
import type { NpsAlert, NpsParkDetails, NpsVideo } from "@/lib/nps/types";

const account = vi.hoisted(() => ({ status: "guest" as "loading" | "guest" | "signed-in" }));
vi.mock("@/components/session-collection-provider", () => ({ useAccount: () => ({ status: account.status }) }));
vi.mock("@/lib/auth-client", () => ({ signInWithGoogle: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/data/park-outlines.generated.json", () => ({
  default: { yosemite: { d: "M0 0L120 0L120 80Z", w: 120, h: 80 } },
}));
vi.mock("@/lib/nps/client", () => ({ getParkDetails: vi.fn(), getParkAlerts: vi.fn(), getParkVideos: vi.fn() }));
vi.mock("canvas-confetti", () => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  const confetti = Object.assign(vi.fn(), { create: vi.fn(() => fire) });
  return { default: confetti };
});
const { notFound } = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
vi.mock("next/navigation", () => ({
  notFound,
  usePathname: () => "/parks/zion",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() }),
}));

const details = vi.mocked(getParkDetails);
const alerts = vi.mocked(getParkAlerts);
const videos = vi.mocked(getParkVideos);

const ZION_DETAILS: NpsParkDetails = {
  fullName: "Zion National Park",
  description: "Follow the paths where ancient native people and pioneers walked.",
  url: "https://www.nps.gov/zion/index.htm",
  images: [
    { url: "https://www.nps.gov/common/uploads/zion-1.jpg", altText: "Canyon walls at sunset", title: "Sunset", credit: "NPS/Jane Doe", caption: "" },
  ],
  weatherInfo: "",
  entrancePasses: [],
  contacts: { phones: [], emails: [] },
  addresses: [],
  operatingHours: [{ name: "Zion", description: "Open 24 hours a day, year-round.", standardHours: null, exceptions: [] }],
  entranceFees: [{ cost: "35.00", title: "Private Vehicle", description: "7 days" }],
  activities: ["Hiking", "Camping", "Stargazing"],
};

const ALL_DAY = { monday: "All Day", tuesday: "All Day", wednesday: "All Day", thursday: "All Day", friday: "All Day", saturday: "All Day", sunday: "All Day" };
const CLOSED = { monday: "Closed", tuesday: "Closed", wednesday: "Closed", thursday: "Closed", friday: "Closed", saturday: "Closed", sunday: "Closed" };
const DAYTIME = { monday: "7:00AM - 9:00PM", tuesday: "7:00AM - 9:00PM", wednesday: "7:00AM - 9:00PM", thursday: "7:00AM - 9:00PM", friday: "7:00AM - 9:00PM", saturday: "8:00AM - 5:00PM", sunday: "8:00AM - 5:00PM" };

/** Yosemite-shaped: two hours sets, a pass, an upcoming and a past exception, full contacts. */
const YOSEMITE_DETAILS: NpsParkDetails = {
  fullName: "Yosemite National Park",
  description: "Not just a great valley, but a shrine to human foresight.",
  url: "https://www.nps.gov/yose/index.htm",
  images: [
    { url: "https://www.nps.gov/common/uploads/yose-1.jpg", altText: "Half Dome at dusk", title: "Half Dome", credit: "NPS/Al Golub", caption: "Half Dome glows above the valley floor." },
    { url: "https://www.nps.gov/common/uploads/yose-2.jpg", altText: "Tunnel View", title: "Tunnel View", credit: "NPS", caption: "Tunnel View" },
  ],
  weatherInfo: "Summers are hot and dry.\nWinters bring snow above 5,000 feet.",
  entrancePasses: [{ cost: "70.00", title: "Yosemite Annual Pass", description: "Valid for one year." }],
  contacts: {
    phones: [
      { type: "Fax", number: "209/372-0000", extension: "" },
      { type: "Voice", number: "209/372-0200", extension: "" },
    ],
    emails: ["yose_web_manager@nps.gov"],
  },
  addresses: [
    { type: "Mailing", line1: "PO Box 577", line2: "", line3: "", city: "Yosemite National Park", stateCode: "CA", postalCode: "95389" },
    { type: "Physical", line1: "9035 Village Drive", line2: "", line3: "", city: "Yosemite National Park", stateCode: "CA", postalCode: "95389" },
  ],
  operatingHours: [
    {
      name: "Yosemite National Park",
      description: "Yosemite is open 24 hours a day.",
      standardHours: ALL_DAY,
      exceptions: [
        { name: "Old closure", startDate: "2025-01-01", endDate: "2025-01-05", hours: CLOSED },
        { name: "Glacier Point Road rehabilitation", startDate: "2027-05-22", endDate: "2027-09-07", hours: CLOSED },
      ],
    },
    { name: "Hetch Hetchy Entrance", description: "Hours vary by season.", standardHours: DAYTIME, exceptions: [] },
  ],
  entranceFees: [{ cost: "35.00", title: "Private Vehicle", description: "7 days" }],
  activities: ["Hiking", "Climbing"],
};

/** American Samoa-shaped: one hours set, no passes, no exceptions, no weather. */
const SPARSE_DETAILS: NpsParkDetails = {
  fullName: "National Park of American Samoa",
  description: "Remote and rarely visited.",
  url: "https://www.nps.gov/npsa/index.htm",
  images: [{ url: "https://www.nps.gov/common/uploads/npsa-1.jpg", altText: "Ofu beach", title: "Ofu Beach", credit: "NPS", caption: "Ofu Beach" }],
  weatherInfo: "",
  entrancePasses: [],
  contacts: { phones: [{ type: "Voice", number: "6846337085", extension: "0021" }], emails: [] },
  addresses: [],
  operatingHours: [{ name: "American Samoa", description: "", standardHours: ALL_DAY, exceptions: [] }],
  entranceFees: [],
  activities: [],
};

const CLOSURE: NpsAlert = {
  id: "",
  title: "Kolob Canyons Road closed",
  description: "The road is closed for repairs.",
  category: "Park Closure",
  url: "https://www.nps.gov/zion/planyourvisit/conditions.htm",
};

const VIDEO: NpsVideo = {
  id: "",
  title: "Yosemite Nature Notes 27: Bighorn Sheep",
  description: "",
  credit: "NPS",
  durationMs: 538000,
  src: "https://www.nps.gov/nps-audiovideo/legacy/yose/bighorn_1280x720.mp4",
  poster: null,
  captionsVtt: null,
  permalink: "",
};

/** Awaits async server components in an element tree so it can render in jsdom. */
async function resolveTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveTree));
  if (!isValidElement(node)) return node;
  const el = node as ReactElement<{ children?: ReactNode }>;
  if (typeof el.type === "function" && el.type.constructor.name === "AsyncFunction") {
    const fn = el.type as (props: unknown) => Promise<ReactNode>;
    return resolveTree(await fn(el.props));
  }
  if (el.props.children === undefined) return el;
  const children = await resolveTree(el.props.children);
  return Array.isArray(children) ? cloneElement(el, undefined, ...children) : cloneElement(el, undefined, children);
}

const props = (slug: string) => ({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });

function renderWithProviders(ui: ReactNode) {
  return render(
    <CollectionProvider store={new LocalStorageStore(null)}>
      <WishlistProvider>
        <CelebrationProvider>{ui}</CelebrationProvider>
      </WishlistProvider>
    </CollectionProvider>,
  );
}

async function renderPage(slug: string) {
  const page = await ParkPage(props(slug));
  return renderWithProviders(await resolveTree(page));
}

async function renderLive(slug: string) {
  const park = getPark(slug)!;
  return renderWithProviders(await ParkLiveSections({ park }));
}

beforeEach(() => {
  details.mockReset();
  alerts.mockReset();
  videos.mockReset();
  videos.mockResolvedValue([]);
  notFound.mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("park page", () => {
  it("shows the unavailable note when details and alerts are null, and the header still renders", async () => {
    details.mockResolvedValue(null);
    alerts.mockResolvedValue(null);
    await renderPage("zion");

    expect(await screen.findByText("Live park info is unavailable right now. Your collection is unaffected.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Zion National Park" })).toBeInTheDocument();
    expect(screen.getByText("Established 1919")).toBeInTheDocument();
  });

  it("shows About and activities, and no alerts heading, when details are present and alerts are empty", async () => {
    details.mockResolvedValue(ZION_DETAILS);
    alerts.mockResolvedValue([]);
    await renderLive("zion");

    expect(screen.queryByRole("heading", { name: /Current alerts/ })).not.toBeInTheDocument();
    expect(screen.getByText(ZION_DETAILS.description)).toBeInTheDocument();
    expect(screen.getByText("Hiking")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Canyon walls at sunset" })).toBeInTheDocument();
    expect(screen.queryByText(/Live park info is unavailable/)).not.toBeInTheDocument();
  });

  it("shows a Park Closure alert under Current alerts", async () => {
    details.mockResolvedValue(ZION_DETAILS);
    alerts.mockResolvedValue([CLOSURE]);
    await renderLive("zion");

    const section = screen.getByRole("region", { name: "Current alerts (1)" });
    fireEvent.click(within(section).getByRole("button", { name: /Kolob Canyons Road closed/ }));
    const more = within(section).getByRole("link", { name: /More info/ });
    expect(more).toHaveAttribute("href", CLOSURE.url);
    expect(more).toHaveAttribute("target", "_blank");
    expect(more).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders no More info link unless the URL is https on nps.gov", async () => {
    details.mockResolvedValue(ZION_DETAILS);
    for (const url of ["javascript:alert(1)", "http://www.nps.gov/zion/", "https://example.com/zion", "https://www.nps.gov.evil.test/"]) {
      alerts.mockResolvedValue([{ ...CLOSURE, url }]);
      const { unmount } = await renderLive("zion");
      fireEvent.click(screen.getByRole("button", { name: /Kolob Canyons Road closed/ }));
      expect(screen.getByText(CLOSURE.description)).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /More info/ })).not.toBeInTheDocument();
      unmount();
    }
    alerts.mockResolvedValue([{ ...CLOSURE, url: "https://home.nps.gov/zion/alert" }]);
    await renderLive("zion");
    fireEvent.click(screen.getByRole("button", { name: /Kolob Canyons Road closed/ }));
    expect(screen.getByRole("link", { name: /More info/ })).toHaveAttribute("href", "https://home.nps.gov/zion/alert");
  });

  it("shows the entrance fee title alone when the cost is empty, and no row when both are empty", async () => {
    alerts.mockResolvedValue([]);
    details.mockResolvedValue({ ...ZION_DETAILS, entranceFees: [{ cost: "", title: "Free entry", description: "" }] });
    const { unmount } = await renderLive("zion");
    expect(screen.getByText("Free entry")).toBeInTheDocument();
    expect(screen.queryByText(/^\$/)).not.toBeInTheDocument();
    unmount();
    details.mockResolvedValue({ ...ZION_DETAILS, entranceFees: [{ cost: "", title: "", description: "x" }] });
    await renderLive("zion");
    expect(screen.queryByText("Entrance fee")).not.toBeInTheDocument();
  });

  it("shows the unavailable note when details exist but every displayed field is empty", async () => {
    alerts.mockResolvedValue([]);
    details.mockResolvedValue({ fullName: "", description: "", url: "", images: [], weatherInfo: "", entrancePasses: [], contacts: { phones: [], emails: [] }, addresses: [], operatingHours: [], entranceFees: [], activities: [] });
    await renderLive("zion");
    expect(screen.getByText("Live park info is unavailable right now. Your collection is unaffected.")).toBeInTheDocument();
  });

  it("shows alerts while details are null", async () => {
    details.mockResolvedValue(null);
    alerts.mockResolvedValue([CLOSURE]);
    await renderLive("zion");

    expect(screen.getByRole("heading", { name: "Current alerts (1)" })).toBeInTheDocument();
    expect(screen.getByText("Kolob Canyons Road closed")).toBeInTheDocument();
    expect(screen.getByText("Live park info is unavailable right now. Your collection is unaffected.")).toBeInTheDocument();
  });

  it("asks NPS for seki for both Kings Canyon and Sequoia", async () => {
    details.mockResolvedValue(null);
    alerts.mockResolvedValue(null);
    await renderLive("kings-canyon");
    cleanup();
    await renderLive("sequoia");

    expect(details).toHaveBeenCalledTimes(2);
    expect(details.mock.calls.map((c) => c[0])).toEqual(["seki", "seki"]);
    expect(alerts.mock.calls.map((c) => c[0])).toEqual(["seki", "seki"]);
  });

  it("generates all 63 park pages", async () => {
    expect(await generateStaticParams()).toHaveLength(63);
  });

  it("titles the page after the park", async () => {
    const meta = await generateMetadata(props("zion"));
    expect(meta.title).toBe("Zion National Park");
  });

  it("calls notFound for an unknown slug", async () => {
    await expect(ParkPage(props("zoin"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  it("renders the not-found page with a way back to the map", () => {
    render(<ParkNotFound />);
    expect(screen.getByRole("heading", { name: "Park not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the map" })).toHaveAttribute("href", "/");
  });

  it("draws the park's outline in the header when there is one, and nothing otherwise", async () => {
    details.mockResolvedValue(null);
    alerts.mockResolvedValue(null);
    const { unmount } = await renderPage("yosemite");
    const outlines = screen.getAllByRole("img", { name: "Outline of Yosemite National Park" });
    expect(outlines.length).toBeGreaterThan(0);
    expect(outlines[0].querySelector("path")).toHaveAttribute("d", "M0 0L120 0L120 80Z");
    expect(outlines[0]).toHaveAttribute("viewBox", "0 0 120 80");
    unmount();

    await renderPage("zion");
    expect(screen.queryByRole("img", { name: /^Outline of/ })).not.toBeInTheDocument();
  });

  it("takes the outline as a prop, so the outlines file stays on the server", () => {
    renderWithProviders(<ParkHeader park={getPark("zion")!} outline={{ d: "M1 1L9 1L9 9Z", w: 10, h: 10 }} />);
    expect(screen.getAllByRole("img", { name: "Outline of Zion National Park" })[0].querySelector("path")).toHaveAttribute(
      "d",
      "M1 1L9 1L9 9Z",
    );
  });
});

describe("park live sections", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
    alerts.mockResolvedValue([]);
  });

  it("orders the headings About, When to go, Plan your visit, with their anchor ids", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    await renderLive("yosemite");
    const h2s = screen.getAllByRole("heading", { level: 2 });
    expect(h2s.map((h) => h.textContent)).toEqual(["About", "When to go", "Plan your visit"]);
    expect(h2s.map((h) => h.id)).toEqual(["park-about", "park-when", "park-visit"]);
    expect(screen.getByText("Winters bring snow above 5,000 feet.")).toBeInTheDocument();
  });

  it("names each hours set, says Open 24 hours, shows a compact week and only upcoming exceptions", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    await renderLive("yosemite");
    const visit = screen.getByRole("complementary", { name: "Plan your visit" });
    expect(within(visit).getByText("Yosemite National Park")).toBeInTheDocument();
    expect(within(visit).getByText("Hetch Hetchy Entrance")).toBeInTheDocument();
    expect(within(visit).getByText("Open 24 hours")).toBeInTheDocument();
    expect(within(visit).getByText("Mon–Fri 7:00AM - 9:00PM · Sat–Sun 8:00AM - 5:00PM")).toBeInTheDocument();
    expect(within(visit).getByText("Glacier Point Road rehabilitation · May 22 – Sep 7, 2027 · Closed")).toBeInTheDocument();
    expect(within(visit).queryByText(/Old closure/)).not.toBeInTheDocument();
  });

  it("keeps an exception through its last day in Hawaii (R8), even once that day is over on the mainland", async () => {
    // 05:00 UTC on Dec 14: Dec 13 in Honolulu, Dec 14 in the eastern parks.
    vi.setSystemTime(new Date("2026-12-14T05:00:00Z"));
    details.mockResolvedValue({
      ...SPARSE_DETAILS,
      operatingHours: [
        {
          name: "American Samoa",
          description: "",
          standardHours: ALL_DAY,
          exceptions: [{ name: "Storm closure", startDate: "2026-12-10", endDate: "2026-12-13", hours: CLOSED }],
        },
      ],
    });
    await renderLive("american-samoa");
    expect(screen.getByText(/^Storm closure · Dec 10/)).toBeInTheDocument();
  });

  it("falls back to the description when the week can't be summarized, and leaves out an empty set", async () => {
    details.mockResolvedValue({
      ...SPARSE_DETAILS,
      operatingHours: [
        { name: "Visitor center", description: "Open daily in summer.", standardHours: { ...ALL_DAY, friday: "" }, exceptions: [] },
        { name: "Backcountry", description: " ", standardHours: null, exceptions: [] },
      ],
    });
    await renderLive("american-samoa");
    expect(screen.getByText("Open daily in summer.")).toBeInTheDocument();
    expect(screen.queryByText("Open 24 hours")).not.toBeInTheDocument();
    // Only one set has anything to show, so it isn't labelled.
    expect(screen.queryByText("Visitor center")).not.toBeInTheDocument();
    expect(screen.queryByText("Backcountry")).not.toBeInTheDocument();
  });

  it("shows passes under the entrance fee only when there are passes", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    const { unmount } = await renderLive("yosemite");
    // One money format: whole dollars drop the cents. The pass's NPS title already says what it is (R5).
    expect(screen.getByText("$35 · Private Vehicle")).toBeInTheDocument();
    expect(screen.getByText("Yosemite Annual Pass · $70")).toBeInTheDocument();
    unmount();
    details.mockResolvedValue(SPARSE_DETAILS);
    await renderLive("american-samoa");
    expect(screen.queryByText(/Annual/)).not.toBeInTheDocument();
  });

  it("names an untitled pass, and keeps cents and non-numeric costs as given", async () => {
    details.mockResolvedValue({
      ...YOSEMITE_DETAILS,
      entranceFees: [{ cost: "12.50", title: "Per Person", description: "" }],
      entrancePasses: [
        { cost: "80.00", title: "", description: "" },
        { cost: "Varies", title: "Interagency Pass", description: "" },
        { cost: "", title: "Senior Pass", description: "" },
      ],
    });
    await renderLive("yosemite");
    const visit = screen.getByRole("complementary", { name: "Plan your visit" });
    expect(within(visit).getByText("$12.50 · Per Person")).toBeInTheDocument();
    expect(within(visit).getByText("Annual pass · $80")).toBeInTheDocument();
    expect(within(visit).getByText("Interagency Pass · Varies")).toBeInTheDocument();
    expect(within(visit).getByText("Senior Pass")).toBeInTheDocument();
  });

  it("links the Voice phone, the email and the physical address", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    await renderLive("yosemite");
    const visit = screen.getByRole("complementary", { name: "Plan your visit" });
    expect(within(visit).getByRole("link", { name: /\(209\) 372-0200/ })).toHaveAttribute("href", "tel:2093720200");
    expect(within(visit).queryByText(/372-0000/)).not.toBeInTheDocument();
    expect(within(visit).getByRole("link", { name: /yose_web_manager@nps.gov/ })).toHaveAttribute("href", "mailto:yose_web_manager@nps.gov");
    const address = within(visit).getByRole("link", { name: /9035 Village Drive, Yosemite National Park, CA 95389/ });
    expect(address).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=9035%20Village%20Drive%2C%20Yosemite%20National%20Park%2C%20CA%2095389",
    );
    expect(address).toHaveAttribute("target", "_blank");
  });

  it("shows a caption under a photo only when it differs from the title, and links to more photos", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    await renderLive("yosemite");
    const about = screen.getByRole("region", { name: "About" });
    expect(within(about).getByText("Half Dome glows above the valley floor.")).toBeInTheDocument();
    expect(within(about).queryByText("Tunnel View")).not.toBeInTheDocument();
    expect(within(about).getByText("NPS/Al Golub")).toBeInTheDocument();
    const more = within(about).getByRole("link", { name: "More photos and videos on NPS ↗" });
    expect(more).toHaveAttribute("href", "https://www.nps.gov/yose/learn/photosmultimedia/index.htm");
    expect(more).toHaveAttribute("target", "_blank");
  });

  it("leaves out When to go when there is no weather info, and anything empty in Plan your visit", async () => {
    details.mockResolvedValue(SPARSE_DETAILS);
    await renderLive("american-samoa");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["About", "Plan your visit"]);
    expect(screen.queryByRole("heading", { name: "When to go" })).not.toBeInTheDocument();
    expect(screen.getByText("Open 24 hours")).toBeInTheDocument();
    expect(screen.queryByText("Entrance fee")).not.toBeInTheDocument();
    expect(screen.queryByText("Activities")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Phone: (684) 633-7085 ext. 0021" })).toHaveAttribute("href", "tel:6846337085");
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(screen.queryByText("American Samoa")).not.toBeInTheDocument();
  });

  it("puts About over When to go beside Plan your visit, then Videos full width below, with no video element until play", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    videos.mockResolvedValue([VIDEO]);
    await renderLive("yosemite");
    // Page order is phone order: About, When to go, Plan your visit, Videos.
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "About",
      "When to go",
      "Plan your visit",
      "Videos",
    ]);
    const about = screen.getByRole("region", { name: "About" });
    const when = screen.getByRole("region", { name: "When to go" });
    const visit = screen.getByRole("complementary", { name: "Plan your visit" });
    const videosSection = screen.getByRole("region", { name: "Videos" });
    // Desktop: About and When to go stack in the left column; Plan your visit is the right column.
    const columns = about.closest("[data-slot=park-columns]");
    expect(columns).not.toBeNull();
    expect(when.parentElement).toBe(about.parentElement);
    expect(about.parentElement).not.toBe(columns);
    expect(visit.parentElement).toBe(columns);
    // Videos spans the page below both columns.
    expect(columns!.contains(videosSection)).toBe(false);
    expect(columns!.compareDocumentPosition(videosSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(screen.getByRole("button", { name: `Play ${VIDEO.title}` })).toBeInTheDocument();
    expect(document.querySelector("video")).toBeNull();
    expect(screen.getByRole("link", { name: "More videos on NPS ↗" })).toHaveAttribute(
      "href",
      "https://www.nps.gov/yose/learn/photosmultimedia/index.htm",
    );
  });

  it("keeps the jump bar out of the page column, so it can span the window, and the sections in it", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    await renderLive("yosemite");
    const nav = screen.getByRole("navigation", { name: "On this page" });
    expect(nav.closest("[data-slot=page-column]")).toBeNull();
    expect(nav.querySelector("[data-slot=page-column] ul")).not.toBeNull();
    expect(screen.getByRole("region", { name: "About" }).closest("[data-slot=page-column]")).not.toBeNull();
  });

  it("shows no Videos section when the videos fetch fails", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    videos.mockResolvedValue(null);
    await renderLive("yosemite");
    expect(screen.getByRole("heading", { name: "About" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Videos" })).not.toBeInTheDocument();
    expect(videos).toHaveBeenCalledWith("yose");
  });

  it("still shows the unavailable note when there are no details", async () => {
    details.mockResolvedValue(null);
    await renderLive("yosemite");
    expect(screen.getByText("Live park info is unavailable right now. Your collection is unaffected.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "About" })).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "On this page" })).not.toBeInTheDocument();
  });

  it("puts a jump bar first that links to every section, in page order", async () => {
    details.mockResolvedValue(YOSEMITE_DETAILS);
    videos.mockResolvedValue([VIDEO]);
    const { container } = await renderLive("yosemite");
    const nav = screen.getByRole("navigation", { name: "On this page" });
    expect(container.firstElementChild?.firstElementChild).toBe(nav);
    expect(within(nav).getAllByRole("link").map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["About", "#park-about"],
      ["When to go", "#park-when"],
      ["Plan your visit", "#park-visit"],
      ["Videos", "#park-videos"],
    ]);
    for (const link of within(nav).getAllByRole("link")) {
      expect(document.getElementById(link.getAttribute("href")!.slice(1))).toBeInTheDocument();
    }
  });

  it("leaves Videos and When to go out of the jump bar when those sections aren't there", async () => {
    details.mockResolvedValue(SPARSE_DETAILS);
    await renderLive("american-samoa");
    const nav = screen.getByRole("navigation", { name: "On this page" });
    expect(within(nav).getAllByRole("link").map((l) => l.textContent)).toEqual(["About", "Plan your visit"]);
  });

  it("shows no jump bar when only one section renders", async () => {
    details.mockResolvedValue({ ...SPARSE_DETAILS, description: "", images: [] });
    await renderLive("american-samoa");
    expect(screen.getByRole("heading", { name: "Plan your visit" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "On this page" })).not.toBeInTheDocument();
  });
});

describe("Want to go on the park page", () => {
  afterEach(cleanup);

  it("sits beside Collect in the header and in the phone's sticky bar", async () => {
    details.mockResolvedValue(null);
    alerts.mockResolvedValue([]);
    videos.mockResolvedValue([]);
    const { container } = await renderPage("zion");
    const all = screen.getAllByRole("button", { name: "Want to go Zion" });
    expect(all).toHaveLength(2);
    const bar = container.querySelector<HTMLElement>("[data-sticky-bar]")!;
    expect(within(bar).getByRole("button", { name: "Want to go Zion" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Zion National Park" })).getByRole("button", { name: "Want to go Zion" })).toBeInTheDocument();
  });
});
