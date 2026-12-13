import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NpsVideo } from "@/lib/nps/types";
import { ParkVideos, formatDuration } from "./park-videos";

const MORE = "https://www.nps.gov/yose/learn/photosmultimedia/index.htm";

const BIGHORN: NpsVideo = {
  id: "",
  title: "Yosemite Nature Notes 27: Bighorn Sheep",
  description: "Sierra Nevada bighorn sheep return.",
  credit: "NPS",
  durationMs: 538000,
  src: "https://www.nps.gov/nps-audiovideo/legacy/yose/bighorn_1280x720.mp4",
  poster: null,
  captionsVtt: "https://www.nps.gov/nps-audiovideo/legacy/closed-caption/yose-bighornsheep.vtt",
  permalink: "https://www.nps.gov/media/video/view.htm?id=1",
};

const FROGS: NpsVideo = {
  id: "",
  title: "Yosemite Nature Notes 32: Mountain Yellow-Legged Frog",
  description: "",
  credit: "NPS",
  durationMs: 453000,
  src: "https://www.nps.gov/nps-audiovideo/legacy/yose/frogs_1280x720.mp4",
  poster: "https://www.nps.gov/common/uploads/yose-frogs.jpg",
  captionsVtt: null,
  permalink: "",
};

function renderVideos(videos: NpsVideo[]) {
  return render(<ParkVideos videos={videos} moreHref={MORE} parkName="Yosemite National Park" parkSlug="yosemite" />);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("formatDuration", () => {
  it("formats milliseconds as m:ss", () => {
    expect(formatDuration(538000)).toBe("8:58");
    expect(formatDuration(453000)).toBe("7:33");
    expect(formatDuration(71738)).toBe("1:12");
    expect(formatDuration(5000)).toBe("0:05");
  });
});

describe("ParkVideos", () => {
  it("shows a card per video with its title and duration, and the more link", () => {
    renderVideos([BIGHORN, FROGS]);
    const section = screen.getByRole("region", { name: "Videos" });
    const cards = within(section).getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByRole("heading", { level: 3, name: BIGHORN.title })).toBeInTheDocument();
    expect(within(cards[0]).getByText("8:58", { selector: "[data-slot=video-duration] *" })).toBeInTheDocument();
    expect(within(cards[1]).getByRole("heading", { level: 3, name: FROGS.title })).toBeInTheDocument();
    expect(within(cards[1]).getByText("7:33", { selector: "[data-slot=video-duration] *" })).toBeInTheDocument();
    const more = within(section).getByRole("link", { name: "More videos on NPS ↗" });
    expect(more).toHaveAttribute("href", MORE);
    expect(more).toHaveAttribute("target", "_blank");
    expect(more).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(section).getByRole("heading", { level: 2, name: "Videos" })).toHaveAttribute("id", "park-videos");
  });

  it("creates no video element before play is pressed", () => {
    renderVideos([BIGHORN, FROGS]);
    expect(document.querySelector("video")).toBeNull();
    expect(screen.getByRole("button", { name: `Play ${BIGHORN.title}` })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Play ${FROGS.title}` })).toBeInTheDocument();
  });

  it("credits each video under its title and duration, when NPS gives a credit", () => {
    renderVideos([{ ...BIGHORN, credit: "NPS/Steven Bumgardner" }, { ...FROGS, credit: "  " }]);
    const cards = within(screen.getByRole("region", { name: "Videos" })).getAllByRole("listitem");
    const credit = within(cards[0]).getByText("NPS/Steven Bumgardner");
    expect(credit).toHaveAttribute("data-slot", "video-credit");
    expect(cards[1].querySelector("[data-slot=video-credit]")).toBeNull();
  });

  it("swaps in a video with its source and captions track when play is pressed", () => {
    renderVideos([BIGHORN, FROGS]);
    fireEvent.click(screen.getByRole("button", { name: `Play ${BIGHORN.title}` }));
    const video = document.querySelector("video")!;
    expect(video).not.toBeNull();
    expect(video).toHaveAttribute("src", BIGHORN.src);
    expect(video).toHaveAttribute("preload", "none");
    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("playsinline");
    const track = video.querySelector("track")!;
    expect(track).toHaveAttribute("kind", "captions");
    expect(track).toHaveAttribute("srclang", "en");
    expect(track).toHaveAttribute("label", "English");
    expect(track).toHaveAttribute("default");
    // Same-origin, and park-checked: the route serves only caption files from this park's videos.
    expect(track).toHaveAttribute("src", `/api/nps-captions?park=yosemite&url=${encodeURIComponent(BIGHORN.captionsVtt!)}`);
    expect(screen.queryByRole("button", { name: `Play ${BIGHORN.title}` })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(video);
  });

  it("adds no track when a video has no captions", () => {
    renderVideos([FROGS]);
    fireEvent.click(screen.getByRole("button", { name: `Play ${FROGS.title}` }));
    expect(document.querySelector("video track")).toBeNull();
  });

  it("pauses the playing video when another one starts", () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    renderVideos([BIGHORN, FROGS]);
    fireEvent.click(screen.getByRole("button", { name: `Play ${BIGHORN.title}` }));
    fireEvent.click(screen.getByRole("button", { name: `Play ${FROGS.title}` }));
    const [first, second] = Array.from(document.querySelectorAll("video"));
    fireEvent.play(first);
    pause.mockClear();
    fireEvent.play(second);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(pause.mock.contexts[0]).toBe(first);
  });

  it("shows the park-palette placeholder for a video without a poster, and the poster otherwise", () => {
    renderVideos([BIGHORN, FROGS]);
    const [noPoster, withPoster] = screen.getAllByRole("listitem");
    const placeholder = noPoster.querySelector("[data-slot=video-placeholder]");
    expect(placeholder).not.toBeNull();
    expect(placeholder).toHaveTextContent("Yosemite National Park");
    expect(noPoster.querySelector("img")).toBeNull();
    expect(withPoster.querySelector("[data-slot=video-placeholder]")).toBeNull();
    expect(withPoster.querySelector("img")).not.toBeNull();
  });

  it("shows at most 4 videos", () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ ...FROGS, title: `Video ${i}` }));
    renderVideos(many);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("renders nothing for an empty list", () => {
    const { container } = renderVideos([]);
    expect(container).toBeEmptyDOMElement();
  });
});
