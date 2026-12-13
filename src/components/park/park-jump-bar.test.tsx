import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParkJumpBar } from "./park-jump-bar";

const SECTIONS = [
  { id: "park-about", label: "About" },
  { id: "park-when", label: "When to go" },
  { id: "park-visit", label: "Plan your visit" },
  { id: "park-videos", label: "Videos" },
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

/** Scrolls the page and pins the bar at the viewport top, as when it sticks. */
function stick(nav: HTMLElement, stuck = true) {
  Object.defineProperty(window, "scrollY", { configurable: true, value: stuck ? 600 : 0 });
  nav.getBoundingClientRect = () => ({ top: stuck ? 0 : 300 }) as DOMRect;
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
});

describe("ParkJumpBar", () => {
  it("links to each section in order", () => {
    render(<ParkJumpBar sections={SECTIONS} />);
    const nav = screen.getByRole("navigation", { name: "On this page" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["About", "When to go", "Plan your visit", "Videos"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["#park-about", "#park-when", "#park-visit", "#park-videos"]);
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
    // Scrolled so When to go (under About) has just passed under the bar; Plan your visit, beside
    // About, is further up; Videos is still below.
    const tops: Record<string, number> = { "park-about": -900, "park-visit": -900, "park-when": 40, "park-videos": 700 };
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
    // Desktop: About (left column) and Plan your visit (right column) share a top.
    const tops: Record<string, number> = { "park-about": 64, "park-visit": 64, "park-when": 600, "park-videos": 1400 };
    for (const [id, top] of Object.entries(tops)) {
      document.getElementById(id)!.getBoundingClientRect = () => ({ top }) as DOMRect;
    }
    const report = () => act(() => callbacks[0]([{ target: document.getElementById("park-visit")!, isIntersecting: true }]));
    report();
    expect(within(nav).getByRole("link", { name: "About" })).toHaveAttribute("aria-current", "location");
    act(() => within(nav).getByRole("link", { name: "Plan your visit" }).click());
    act(() => vi.advanceTimersByTime(1000));
    report();
    expect(within(nav).getByRole("link", { name: "Plan your visit" })).toHaveAttribute("aria-current", "location");
    vi.useRealTimers();
  });

  it("removes its scrollend listener and timer when it unmounts mid-jump", () => {
    mockIntersectionObserver();
    const setTimer = vi.spyOn(window, "setTimeout");
    const clearTimer = vi.spyOn(window, "clearTimeout");
    const remove = vi.spyOn(window, "removeEventListener");
    const { unmount } = renderWithHeadings();
    act(() => within(screen.getByRole("navigation", { name: "On this page" })).getByRole("link", { name: "Videos" }).click());
    const lock = setTimer.mock.calls.findIndex(([, ms]) => ms === 1000);
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(remove).not.toHaveBeenCalledWith("scrollend", expect.any(Function));
    unmount();
    expect(remove).toHaveBeenCalledWith("scrollend", expect.any(Function));
    expect(clearTimer).toHaveBeenCalledWith(setTimer.mock.results[lock].value);
    vi.restoreAllMocks();
  });

  it("hides the brand mark, out of focus and the accessibility tree, until the bar is stuck", () => {
    render(<ParkJumpBar sections={SECTIONS} />);
    const nav = screen.getByRole("navigation", { name: "On this page" });
    const top = nav.querySelector<HTMLButtonElement>('button[aria-label="Back to top"]')!;
    expect(top).not.toBeNull();
    expect(top).toHaveAttribute("aria-hidden", "true");
    expect(top).toHaveAttribute("tabindex", "-1");
    expect(top).toHaveAttribute("inert");
    expect(top).toHaveClass("opacity-0");
    expect(within(nav).queryByRole("button", { name: "Back to top" })).not.toBeInTheDocument();

    stick(nav);
    expect(within(nav).getByRole("button", { name: "Back to top" })).toBe(top);
    expect(top).not.toHaveAttribute("aria-hidden");
    expect(top).not.toHaveAttribute("inert");
    expect(top).not.toHaveAttribute("tabindex", "-1");
    expect(top).toHaveClass("opacity-100");
    expect(top).not.toHaveAttribute("aria-current");
    top.focus();
    expect(document.activeElement).toBe(top);

    stick(nav, false);
    expect(top).toHaveAttribute("aria-hidden", "true");
    expect(top).toHaveAttribute("inert");
  });

  it("scrolls to the top and moves focus to the page title when the brand mark is clicked", () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    render(
      <>
        <h1>Yosemite National Park</h1>
        <ParkJumpBar sections={SECTIONS} />
      </>,
    );
    const nav = screen.getByRole("navigation", { name: "On this page" });
    stick(nav);
    fireEvent.click(within(nav).getByRole("button", { name: "Back to top" }));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 }));
  });

  it("marks a link current as soon as it is clicked", () => {
    mockIntersectionObserver();
    renderWithHeadings();
    const nav = screen.getByRole("navigation", { name: "On this page" });
    act(() => within(nav).getByRole("link", { name: "Plan your visit" }).click());
    expect(within(nav).getByRole("link", { name: "Plan your visit" })).toHaveAttribute("aria-current", "location");
  });
});
