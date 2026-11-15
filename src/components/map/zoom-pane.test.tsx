import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZoomPane, type ZoomPaneHandle } from "@/components/map/zoom-pane";

const W = 366;
const H = 263;
const ASPECT = 600 / 960;

function setViewport(desktop: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: desktop && query.includes("min-width: 768px"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
}

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

let resize: (() => void) | undefined;

function setup() {
  const ref = createRef<ZoomPaneHandle>();
  render(
    <ZoomPane ref={ref} aspect={ASPECT} contentClassName="content">
      <button type="button" data-pin="zion">
        Zion
      </button>
      <span data-testid="land">land</span>
    </ZoomPane>,
  );
  const viewport = document.querySelector<HTMLElement>("[data-zoom-viewport]")!;
  const content = document.querySelector<HTMLElement>("[data-zoom-content]")!;
  const pin = screen.getByRole("button", { name: "Zion" });
  viewport.getBoundingClientRect = () => rect(0, 0, W, H);
  // The content's box follows the styles the pane sets on it.
  content.getBoundingClientRect = () => {
    const z = parseFloat(content.style.width || "100") / 100;
    return rect(parseFloat(content.style.left || "0"), parseFloat(content.style.top || "0"), z * W, H + (z - 1) * W * ASPECT);
  };
  return { ref, viewport, content, pin, zoom: () => Number(viewport.dataset.zoom) };
}

type Point = [x: number, y: number];

function touch(target: Element, type: "touchstart" | "touchmove" | "touchend", points: Point[]) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "touches", { value: points.map(([clientX, clientY]) => ({ clientX, clientY })) });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

function tap(target: Element, at: Point) {
  touch(target, "touchstart", [at]);
  touch(target, "touchend", []);
}

beforeEach(() => {
  setViewport(false);
  resize = undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: () => void) {
        resize = cb;
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ZoomPane", () => {
  it("renders its children unzoomed, with the zoom buttons", () => {
    const { content, zoom } = setup();
    expect(zoom()).toBe(1);
    expect(content).toHaveClass("content");
    expect(content.style.width).toBe("");
    const group = screen.getByRole("group", { name: "Map zoom" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reset zoom" })).toBeDisabled();
  });

  it("steps with the buttons, keeps the box height, and stops at 4×", async () => {
    const user = userEvent.setup();
    const { viewport, content, zoom } = setup();
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(zoom()).toBe(2);
    expect(content.style.width).toBe("200%");
    expect(content.style.left).toBe(`${-W / 2}px`);
    expect(viewport.style.height).toBe(`${H}px`);
    expect(viewport.style.touchAction).toBe("none");

    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(zoom()).toBe(4);
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(zoom()).toBe(3);
    await user.click(screen.getByRole("button", { name: "Reset zoom" }));
    expect(zoom()).toBe(1);
    expect(content.style.width).toBe("");
    expect(viewport.style.height).toBe("");
  });

  it("zooms on a two-finger spread and stops the page from zooming", () => {
    const { viewport, content, zoom } = setup();
    const land = screen.getByTestId("land");
    touch(land, "touchstart", [[150, 130], [210, 130]]);
    const move = touch(land, "touchmove", [[120, 130], [240, 130]]);
    expect(move.defaultPrevented).toBe(true);
    expect(zoom()).toBe(2);
    // The midpoint (180, 130) stays under the fingers.
    expect(parseFloat(content.style.left)).toBeCloseTo(-180);
    touch(land, "touchmove", [[0, 130], [3600, 130]]);
    expect(zoom()).toBe(4);
    touch(land, "touchend", []);
    expect(viewport.style.touchAction).toBe("none");
  });

  it("leaves a one-finger drag to the page at 1×", () => {
    const { zoom } = setup();
    const land = screen.getByTestId("land");
    touch(land, "touchstart", [[100, 100]]);
    const move = touch(land, "touchmove", [[100, 40]]);
    expect(move.defaultPrevented).toBe(false);
    expect(zoom()).toBe(1);
  });

  it("pans with one finger when zoomed, within the edges", async () => {
    const user = userEvent.setup();
    const { content } = setup();
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    const land = screen.getByTestId("land");
    touch(land, "touchstart", [[200, 100]]);
    const move = touch(land, "touchmove", [[170, 90]]);
    expect(move.defaultPrevented).toBe(true);
    expect(parseFloat(content.style.left)).toBeCloseTo(-W / 2 - 30);
    touch(land, "touchmove", [[5000, 5000]]);
    expect(parseFloat(content.style.left)).toBe(0);
    expect(parseFloat(content.style.top)).toBe(0);
  });

  it("does not jump when one of two fingers lifts", () => {
    const { content } = setup();
    const land = screen.getByTestId("land");
    touch(land, "touchstart", [[150, 130], [210, 130]]);
    touch(land, "touchmove", [[120, 130], [240, 130]]);
    const left = content.style.left;
    touch(land, "touchend", [[240, 130]]);
    touch(land, "touchmove", [[240, 130]]);
    expect(content.style.left).toBe(left);
    touch(land, "touchmove", [[230, 130]]);
    expect(parseFloat(content.style.left)).toBeCloseTo(parseFloat(left) - 10);
  });

  it("zooms a step on a double-tap, and resets from 4×", () => {
    const { zoom } = setup();
    const land = screen.getByTestId("land");
    tap(land, [100, 100]);
    expect(zoom()).toBe(1);
    tap(land, [102, 101]);
    expect(zoom()).toBe(2);
    tap(land, [100, 100]);
    tap(land, [100, 100]);
    tap(land, [100, 100]);
    tap(land, [100, 100]);
    expect(zoom()).toBe(4);
    tap(land, [100, 100]);
    tap(land, [100, 100]);
    expect(zoom()).toBe(1);
  });

  it("ignores double-taps on a pin and taps far apart", () => {
    const { pin, zoom } = setup();
    tap(pin, [100, 100]);
    tap(pin, [100, 100]);
    expect(zoom()).toBe(1);
    const land = screen.getByTestId("land");
    tap(land, [20, 20]);
    tap(land, [200, 200]);
    expect(zoom()).toBe(1);
  });

  it("ignores gestures at desktop widths", () => {
    setViewport(true);
    const { zoom } = setup();
    const land = screen.getByTestId("land");
    touch(land, "touchstart", [[150, 130], [210, 130]]);
    const move = touch(land, "touchmove", [[120, 130], [240, 130]]);
    expect(move.defaultPrevented).toBe(false);
    expect(zoom()).toBe(1);
  });

  it("reveal() centres an element when zoomed and does nothing at 1×", async () => {
    const user = userEvent.setup();
    const { ref, content, pin } = setup();
    // The pin sits at 90% / 50% of the content.
    pin.getBoundingClientRect = () => {
      const c = content.getBoundingClientRect();
      return rect(c.left + c.width * 0.9 - 22, c.top + c.height * 0.5 - 22, 44, 44);
    };
    act(() => ref.current!.reveal(pin));
    expect(content.style.left).toBe("");

    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    act(() => ref.current!.reveal(pin));
    // Wanted: 183 - 0.9 * 732 = -475.8, clamped to the right edge at 366 - 732.
    expect(parseFloat(content.style.left)).toBeCloseTo(W - 2 * W);
    const c = content.getBoundingClientRect();
    expect(parseFloat(content.style.top)).toBeCloseTo(H / 2 - c.height / 2);
  });

  it("brings a focused pin into view when it is outside the zoomed window", async () => {
    const user = userEvent.setup();
    const { content, pin } = setup();
    pin.getBoundingClientRect = () => {
      const c = content.getBoundingClientRect();
      return rect(c.left + c.width * 0.05 - 22, c.top + c.height * 0.5 - 22, 44, 44);
    };
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    // Centre zoom: the window shows 25%..75% of the content, so the pin at 5% is out of view.
    act(() => pin.focus());
    expect(parseFloat(content.style.left)).toBe(0);
  });

  it("resets when the map's width changes", async () => {
    const user = userEvent.setup();
    const { viewport, zoom } = setup();
    act(() => resize?.());
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(zoom()).toBe(2);
    act(() => resize?.());
    expect(zoom()).toBe(2);
    viewport.getBoundingClientRect = () => rect(0, 0, 820, 263);
    act(() => resize?.());
    expect(zoom()).toBe(1);
  });
});
