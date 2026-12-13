import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParkJumpBar } from "./park-jump-bar";

const SECTIONS = [
  { id: "park-about", label: "About" },
  { id: "park-videos", label: "Videos" },
  { id: "park-when", label: "When to go" },
  { id: "park-visit", label: "Plan your visit" },
];

type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void;

/** A stand-in IntersectionObserver that hands its callback to the test. */
function mockIntersectionObserver() {
  const callbacks: Callback[] = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: Callback) {
        callbacks.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  return callbacks;
}

function renderWithHeadings() {
  return render(
    <>
      <ParkJumpBar sections={SECTIONS} />
      {SECTIONS.map((s) => (
        <h2 key={s.id} id={s.id}>
          {s.label}
        </h2>
      ))}
    </>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ParkJumpBar", () => {
  it("links to each section in order", () => {
    render(<ParkJumpBar sections={SECTIONS} />);
    const nav = screen.getByRole("navigation", { name: "On this page" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["About", "Videos", "When to go", "Plan your visit"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["#park-about", "#park-videos", "#park-when", "#park-visit"]);
  });

  it("renders nothing with fewer than two sections", () => {
    const { container } = render(<ParkJumpBar sections={[SECTIONS[0]]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("marks the section the observer reports as the current location", () => {
    const callbacks = mockIntersectionObserver();
    renderWithHeadings();
    const nav = screen.getByRole("navigation", { name: "On this page" });
    expect(callbacks).toHaveLength(1);
    // Scrolled so When to go has just passed under the bar; Plan your visit is still below it.
    const tops: Record<string, number> = { "park-about": -900, "park-videos": -400, "park-when": 40, "park-visit": 700 };
    for (const [id, top] of Object.entries(tops)) {
      document.getElementById(id)!.getBoundingClientRect = () => ({ top }) as DOMRect;
    }
    act(() => callbacks[0]([{ target: document.getElementById("park-when")!, isIntersecting: false }]));
    expect(within(nav).getByRole("link", { name: "When to go" })).toHaveAttribute("aria-current", "location");
    expect(within(nav).getByRole("link", { name: "About" })).not.toHaveAttribute("aria-current");
  });

  it("breaks a tie between side-by-side headings for the earlier one, or the one last clicked", () => {
    vi.useFakeTimers();
    const callbacks = mockIntersectionObserver();
    renderWithHeadings();
    const nav = screen.getByRole("navigation", { name: "On this page" });
    const tops: Record<string, number> = { "park-about": -900, "park-videos": -400, "park-when": 64, "park-visit": 64 };
    for (const [id, top] of Object.entries(tops)) {
      document.getElementById(id)!.getBoundingClientRect = () => ({ top }) as DOMRect;
    }
    const report = () => act(() => callbacks[0]([{ target: document.getElementById("park-visit")!, isIntersecting: true }]));
    report();
    expect(within(nav).getByRole("link", { name: "When to go" })).toHaveAttribute("aria-current", "location");
    act(() => within(nav).getByRole("link", { name: "Plan your visit" }).click());
    act(() => vi.advanceTimersByTime(1000));
    report();
    expect(within(nav).getByRole("link", { name: "Plan your visit" })).toHaveAttribute("aria-current", "location");
    vi.useRealTimers();
  });

  it("marks a link current as soon as it is clicked", () => {
    mockIntersectionObserver();
    renderWithHeadings();
    const nav = screen.getByRole("navigation", { name: "On this page" });
    act(() => within(nav).getByRole("link", { name: "Plan your visit" }).click());
    expect(within(nav).getByRole("link", { name: "Plan your visit" })).toHaveAttribute("aria-current", "location");
  });
});
