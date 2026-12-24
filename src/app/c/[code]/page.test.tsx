import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { patchSrc } from "@/lib/art";
import { findShared, type SharedView } from "@/server/share-repo";
import SharedCodePage, { generateMetadata } from "./page";

vi.mock("@/server/share-repo", () => ({ findShared: vi.fn() }));
vi.mock("canvas-confetti", () => ({
  default: Object.assign(vi.fn(), { create: vi.fn() }),
}));

const find = vi.mocked(findShared);
const params = (code: string) => ({ params: Promise.resolve({ code }) });

const SHOW = { map: true, milestones: true };
/** Utah, zion collected first. */
const UTAH: SharedView = {
  name: "Sam",
  parks: ["zion", "bryce-canyon", "arches", "canyonlands", "capitol-reef"],
  show: SHOW,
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

  it("is not indexable, and previews with the same title and summary as /share", async () => {
    find.mockResolvedValue(UTAH);
    const meta = await generateMetadata(params("abcdefghij"));
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.title).toBe("Sam’s collection");
    const summary = "5 of 63 national parks collected · 1 of 32 states complete";
    expect(meta.description).toBe(summary);
    expect(meta.openGraph).toMatchObject({
      title: "Sam’s collection",
      description: summary,
      images: [expect.objectContaining({ url: "/brand/share-card.jpg" })],
    });
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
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
