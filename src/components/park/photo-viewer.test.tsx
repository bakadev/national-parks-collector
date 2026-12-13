import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { NpsParkDetails } from "@/lib/nps/types";
import { AboutSection, aboutContent } from "./sections/about-section";

type Img = NpsParkDetails["images"][number];

const img = (n: number, url = `https://www.nps.gov/common/uploads/yose-${n}.jpg`): Img => ({
  url,
  altText: `Alt ${n}`,
  title: `Photo ${n}`,
  credit: `NPS/Photographer ${n}`,
  caption: `Caption for photo ${n}.`,
});

const DETAILS: NpsParkDetails = {
  fullName: "Yosemite National Park",
  description: "Granite cliffs.",
  url: "https://www.nps.gov/yose/index.htm",
  // 5 nps.gov images plus 2 that fail isNpsUrl (excluded from the viewer).
  images: [
    img(1),
    img(2),
    img(98, "https://example.com/not-nps.jpg"),
    img(3),
    img(4),
    img(99, "http://www.nps.gov/insecure.jpg"),
    img(5),
  ],
  weatherInfo: "",
  entrancePasses: [],
  contacts: { phones: [], emails: [] },
  addresses: [],
  operatingHours: [],
  entranceFees: [],
  activities: [],
};

function renderAbout(details: NpsParkDetails = DETAILS) {
  return render(
    <AboutSection
      content={aboutContent(details)!}
      parkName="Yosemite National Park"
      moreHref="https://www.nps.gov/yose/learn/photosmultimedia/index.htm"
    />,
  );
}

afterEach(cleanup);

describe("photo viewer", () => {
  it("shows 3 thumbnails as buttons that open the viewer", () => {
    renderAbout();
    const about = screen.getByRole("region", { name: "About" });
    expect(within(about).getAllByRole("button", { name: /^Open photo: / }).map((b) => b.getAttribute("aria-label"))).toEqual([
      "Open photo: Photo 1",
      "Open photo: Photo 2",
      "Open photo: Photo 3",
    ]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens at the clicked photo, counting only nps.gov images", () => {
    renderAbout();
    fireEvent.click(screen.getByRole("button", { name: "Open photo: Photo 2" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("2 / 5")).toBeInTheDocument();
    expect(within(dialog).getByText("Caption for photo 2.")).toBeInTheDocument();
    expect(within(dialog).getByText("NPS/Photographer 2")).toBeInTheDocument();
    expect(within(dialog).getByRole("img", { name: "Alt 2" })).toBeInTheDocument();
  });

  it("wraps from the last photo to the first, and back", () => {
    renderAbout();
    fireEvent.click(screen.getByRole("button", { name: "Open photo: Photo 1" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Previous photo" }));
    expect(within(dialog).getByText("5 / 5")).toBeInTheDocument();
    expect(within(dialog).getByText("Caption for photo 5.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Next photo" }));
    expect(within(dialog).getByText("1 / 5")).toBeInTheDocument();
  });

  it("moves with the arrow keys", () => {
    renderAbout();
    fireEvent.click(screen.getByRole("button", { name: "Open photo: Photo 3" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(within(dialog).getByText("2 / 5")).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(within(dialog).getByText("4 / 5")).toBeInTheDocument();
  });

  it("closes with the Close button", async () => {
    renderAbout();
    fireEvent.click(screen.getByRole("button", { name: "Open photo: Photo 2" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close photos" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows one photo at a time", () => {
    renderAbout();
    fireEvent.click(screen.getByRole("button", { name: "Open photo: Photo 2" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelectorAll("img")).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole("button", { name: "Next photo" }));
    expect(dialog.querySelectorAll("img")).toHaveLength(1);
    expect(within(dialog).getByRole("img", { name: "Alt 3" })).toBeInTheDocument();
  });

  it("returns focus to the thumbnail that opened it", async () => {
    renderAbout();
    const thumb = screen.getByRole("button", { name: "Open photo: Photo 3" });
    thumb.focus();
    fireEvent.click(thumb);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Next photo" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close photos" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(thumb));
  });

  it("closes with Escape", async () => {
    renderAbout();
    fireEvent.click(screen.getByRole("button", { name: "Open photo: Photo 2" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
