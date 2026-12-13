import { cleanup, render, screen, within } from "@testing-library/react";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ParkNotFound from "@/app/parks/[slug]/not-found";
import ParkPage, { generateMetadata, generateStaticParams } from "@/app/parks/[slug]/page";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { ParkHeader } from "@/components/park/park-header";
import { ParkLiveSections } from "@/components/park/park-live-sections";
import { getPark } from "@/lib/parks";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";
import { getParkAlerts, getParkDetails } from "@/lib/nps/client";
import type { NpsAlert, NpsParkDetails } from "@/lib/nps/types";

vi.mock("server-only", () => ({}));
vi.mock("@/data/park-outlines.generated.json", () => ({
  default: { yosemite: { d: "M0 0L120 0L120 80Z", w: 120, h: 80 } },
}));
vi.mock("@/lib/nps/client", () => ({ getParkDetails: vi.fn(), getParkAlerts: vi.fn() }));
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

const CLOSURE: NpsAlert = {
  id: "",
  title: "Kolob Canyons Road closed",
  description: "The road is closed for repairs.",
  category: "Park Closure",
  url: "https://www.nps.gov/zion/planyourvisit/conditions.htm",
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
      <CelebrationProvider>{ui}</CelebrationProvider>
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
  notFound.mockClear();
});

afterEach(cleanup);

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

    expect(screen.queryByRole("heading", { name: "Current alerts" })).not.toBeInTheDocument();
    expect(screen.getByText(ZION_DETAILS.description)).toBeInTheDocument();
    expect(screen.getByText("Hiking")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Canyon walls at sunset" })).toBeInTheDocument();
    expect(screen.queryByText(/Live park info is unavailable/)).not.toBeInTheDocument();
  });

  it("shows a Park Closure alert under Current alerts", async () => {
    details.mockResolvedValue(ZION_DETAILS);
    alerts.mockResolvedValue([CLOSURE]);
    await renderLive("zion");

    const section = screen.getByRole("region", { name: "Current alerts" });
    expect(within(section).getByText("Kolob Canyons Road closed")).toBeInTheDocument();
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
      expect(screen.getByText("Kolob Canyons Road closed")).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /More info/ })).not.toBeInTheDocument();
      unmount();
    }
    alerts.mockResolvedValue([{ ...CLOSURE, url: "https://home.nps.gov/zion/alert" }]);
    await renderLive("zion");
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

    expect(screen.getByRole("heading", { name: "Current alerts" })).toBeInTheDocument();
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

  it("draws the park's outline in the header when there is one, and nothing otherwise", () => {
    const { unmount } = renderWithProviders(<ParkHeader park={getPark("yosemite")!} />);
    const outlines = screen.getAllByRole("img", { name: "Outline of Yosemite National Park" });
    expect(outlines.length).toBeGreaterThan(0);
    expect(outlines[0].querySelector("path")).toHaveAttribute("d", "M0 0L120 0L120 80Z");
    unmount();

    renderWithProviders(<ParkHeader park={getPark("zion")!} />);
    expect(screen.queryByRole("img", { name: /^Outline of/ })).not.toBeInTheDocument();
  });
});
