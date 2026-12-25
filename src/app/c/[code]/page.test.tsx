import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { patchSrc } from "@/lib/art";
import { lookUpShared, type SharedView } from "@/server/share-repo";
import SharedCodePage, { generateMetadata } from "./page";

vi.mock("@/server/share-repo", () => ({ lookUpShared: vi.fn() }));
vi.mock("canvas-confetti", () => ({
  default: Object.assign(vi.fn(), { create: vi.fn() }),
}));

const find = vi.mocked(lookUpShared);
const params = (code: string, search: Record<string, string> = {}) => ({
  params: Promise.resolve({ code }),
  searchParams: Promise.resolve(search),
});

const SHOW = { map: true, milestones: true };
/** Utah, zion collected first. */
const UTAH: SharedView = {
  name: "Sam",
  parks: ["zion", "bryce-canyon", "arches", "canyonlands", "capitol-reef"],
  show: SHOW,
  visits: [],
};

beforeEach(() => {
  find.mockReset();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
});
afterEach(cleanup);

describe("/c/[code]", () => {
  it("shows the owner's collection under their name, in the order they collected", async () => {
    find.mockResolvedValue(UTAH);
    const { container } = render(await SharedCodePage(params("abcdefghij")));
    expect(find).toHaveBeenCalledWith("abcdefghij");
    expect(screen.getByRole("heading", { level: 1, name: "Sam’s collection" })).toBeInTheDocument();
    expect(screen.getByText(/5 of 63 parks/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Zion/ })).toHaveAttribute("href", "/parks/zion");
    expect(screen.queryByRole("button", { name: /Collect/ })).not.toBeInTheDocument();
    // Utah is complete: its art is the park collected first (zion), not the first A-Z (arches).
    const images = [...container.querySelectorAll("image")].map((i) => i.getAttribute("href") ?? "");
    expect(images.some((h) => h.includes(patchSrc("zion")))).toBe(true);
    expect(images.some((h) => h.includes(patchSrc("arches")))).toBe(false);
  });

  it("renders a name as text, never as markup", async () => {
    find.mockResolvedValue({ ...UTAH, name: "<script>alert(1)</script>" });
    const { container } = render(await SharedCodePage(params("abcdefghij")));
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("<script>alert(1)</script>");
  });

  it("leaves out a hidden name", async () => {
    find.mockResolvedValue({ ...UTAH, name: null });
    render(await SharedCodePage(params("abcdefghij")));
    expect(screen.getByRole("heading", { level: 1, name: "A national parks collection" })).toBeInTheDocument();
    expect((await generateMetadata(params("abcdefghij"))).title).toBe("A national parks collection");
  });

  it("leaves out the map and milestones when they are hidden, and always shows the patches", async () => {
    find.mockResolvedValue(UTAH);
    const { unmount } = render(await SharedCodePage(params("abcdefghij")));
    expect(screen.getByRole("region", { name: "Map" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Milestones earned" })).toBeInTheDocument();
    unmount();
    find.mockResolvedValue({ ...UTAH, show: { map: false, milestones: false } });
    render(await SharedCodePage(params("abcdefghij")));
    expect(screen.queryByRole("region", { name: "Map" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Milestones earned" })).toBeNull();
    expect(screen.getByRole("region", { name: "Patches" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Zion/ })).toBeInTheDocument();
  });

  it("shows visits between the milestones and the patches, with notes as plain text", async () => {
    find.mockResolvedValue({
      ...UTAH,
      visits: [
        { slug: "arches", summary: "1 visit, in 2021", notes: [] },
        {
          slug: "zion",
          summary: "3 visits, first in 2014",
          notes: [{ text: "<b>hi</b> https://example.com", date: "October 2022" }, { text: "שלום", date: "2014" }],
        },
      ],
    });
    render(await SharedCodePage(params("abcdefghij")));
    const names = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label") ?? document.getElementById(r.getAttribute("aria-labelledby")!)?.textContent);
    expect(names).toEqual(["Map", "Milestones earned", "Visits", "Patches"]);

    const visits = within(screen.getByRole("region", { name: "Visits" }));
    expect(visits.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Arches", "Zion"]);
    expect(visits.getByText("3 visits, first in 2014")).toBeInTheDocument();
    const note = visits.getByText("<b>hi</b> https://example.com");
    expect(note.closest("[dir=auto]")).not.toBeNull();
    expect(visits.getByText("October 2022")).toBeInTheDocument();
    expect(visits.queryByRole("link")).toBeNull();
  });

  it("has no Visits section without any, and never mentions them in the preview", async () => {
    find.mockResolvedValue(UTAH);
    render(await SharedCodePage(params("abcdefghij")));
    expect(screen.queryByRole("region", { name: "Visits" })).toBeNull();
    const without = await generateMetadata(params("abcdefghij"));
    find.mockResolvedValue({ ...UTAH, visits: [{ slug: "zion", summary: "3 visits, first in 2014", notes: [{ text: "Gold", date: null }] }] });
    expect(await generateMetadata(params("abcdefghij"))).toEqual(without);
  });

  it("is not indexable, and previews with its own words and picture", async () => {
    find.mockResolvedValue(UTAH);
    const meta = await generateMetadata(params("abcdefghij"));
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.title).toBe("Sam’s collection");
    const summary = "5 of 63 national parks";
    expect(meta.description).toBe(summary);
    expect(meta.openGraph).toMatchObject({
      title: "Sam’s collection",
      description: summary,
      images: [
        expect.objectContaining({
          url: expect.stringMatching(/^\/c\/abcdefghij\/image\?v=[\w-]{12}$/),
          width: 1200,
          height: 630,
          alt: "Sam’s collection. 5 of 63 national parks",
        }),
      ],
    });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("previews what the link shows off", async () => {
    find.mockResolvedValue(UTAH);
    const meta = await generateMetadata(params("abcdefghij", { f: "park-zion", s: "map" }));
    expect(meta.title).toBe("Zion, collected by Sam");
    expect(JSON.stringify(meta.openGraph)).toMatch(/\/c\/abcdefghij\/image\?f=park-zion&s=map&v=/);
  });

  it("falls back to everything once the park is gone, with no sign of what was there", async () => {
    find.mockResolvedValue({ ...UTAH, parks: UTAH.parks.slice(1) });
    const after = await generateMetadata(params("abcdefghij", { f: "park-zion", s: "map" }));
    expect(after).toEqual(await generateMetadata(params("abcdefghij", { s: "map" })));
    expect(JSON.stringify(after)).not.toMatch(/zion/i);
  });

  it("changes the picture's address when the collection changes", async () => {
    const url = async () => JSON.stringify((await generateMetadata(params("abcdefghij"))).openGraph);
    find.mockResolvedValue(UTAH);
    const before = await url();
    find.mockResolvedValue({ ...UTAH, parks: [...UTAH.parks, "acadia"] });
    expect(await url()).not.toBe(before);
  });

  it("shows the same page whatever the link shows off", async () => {
    find.mockResolvedValue(UTAH);
    const plain = render(await SharedCodePage(params("abcdefghij"))).container.innerHTML;
    cleanup();
    const featured = render(await SharedCodePage(params("abcdefghij", { f: "park-zion", s: "green" }))).container.innerHTML;
    const ids = (html: string) => html.replace(/_r_\w+_/g, "");
    expect(ids(featured)).toBe(ids(plain));
  });

  it.each([
    ["an unknown code", "abcdefghij", null],
    ["a disabled code", "disabled01", null],
    ["a NUL byte", "%00", null],
    ["a malformed escape", "%E0%A4%A", null],
    ["a 200-character code", "x".repeat(200), null],
  ])("explains %s instead of failing", async (_label, code, result) => {
    find.mockResolvedValue(result);
    render(await SharedCodePage(params(code)));
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "This collection isn’t shared",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the map" })).toHaveAttribute("href", "/");
    const meta = await generateMetadata(params(code));
    expect(meta.robots).toEqual({ index: false, follow: false });
  });
});
