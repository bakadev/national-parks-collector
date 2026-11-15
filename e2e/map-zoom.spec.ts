import { expect, test, type Page } from "@playwright/test";
import { waitForHydration } from "./helpers";

const viewport = (page: Page) => page.locator("[data-zoom-viewport]");
const pin = (page: Page, slug: string) => page.locator(`[data-pin="${slug}"]`);

async function box(page: Page, selector: string) {
  const b = await page.locator(selector).boundingBox();
  if (!b) throw new Error(`no box for ${selector}`);
  return b;
}

const centre = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** Dispatches a synthetic touch event (Playwright has no multi-touch API that works in WebKit). */
async function touch(page: Page, type: string, points: [number, number][]) {
  return page.evaluate(
    ([type, points]) => {
      const el = document.querySelector("[data-zoom-viewport]")!;
      const r = el.getBoundingClientRect();
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "touches", {
        value: points.map(([x, y]) => ({ clientX: r.left + x, clientY: r.top + y })),
      });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    },
    [type, points] as const,
  );
}

test.describe("map zoom (mobile)", { tag: "@webkit" }, () => {
  test.skip(({ isMobile }) => !isMobile, "phone layout");

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);
  });

  test("the buttons zoom the map inside its box and spread the pins", async ({ page }) => {
    const before = await box(page, "[data-zoom-viewport]");
    const a0 = centre(await box(page, '[data-pin="carlsbad-caverns"]'));
    const b0 = centre(await box(page, '[data-pin="guadalupe-mountains"]'));
    const gap0 = Math.hypot(a0.x - b0.x, a0.y - b0.y);

    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(viewport(page)).toHaveAttribute("data-zoom", "3");

    // The box keeps its size; the page itself is not zoomed and the tab bar is still there.
    const after = await box(page, "[data-zoom-viewport]");
    expect(after.width).toBeCloseTo(before.width, 0);
    expect(after.height).toBeCloseTo(before.height, 0);
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeInViewport();

    // Pins spread apart but keep their 44px hit area.
    const a1 = await box(page, '[data-pin="carlsbad-caverns"]');
    const b1 = await box(page, '[data-pin="guadalupe-mountains"]');
    const gap1 = Math.hypot(centre(a1).x - centre(b1).x, centre(a1).y - centre(b1).y);
    expect(gap1 / gap0).toBeGreaterThan(2.7);
    expect(a1.width).toBeCloseTo(44, 0);

    await page.getByRole("button", { name: "Reset zoom" }).click();
    await expect(viewport(page)).toHaveAttribute("data-zoom", "1");
    const back = centre(await box(page, '[data-pin="carlsbad-caverns"]'));
    expect(back.x).toBeCloseTo(a0.x, 0);
  });

  test("a pinch zooms the map, and a drag pans it", async ({ page }) => {
    await touch(page, "touchstart", [[150, 130], [210, 130]]);
    expect(await touch(page, "touchmove", [[120, 130], [240, 130]])).toBe(true);
    await touch(page, "touchend", []);
    await expect(viewport(page)).toHaveAttribute("data-zoom", "2");
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);

    const before = centre(await box(page, '[data-pin="zion"]'));
    await touch(page, "touchstart", [[200, 120]]);
    expect(await touch(page, "touchmove", [[230, 140]])).toBe(true);
    await touch(page, "touchend", []);
    const after = centre(await box(page, '[data-pin="zion"]'));
    expect(after.x - before.x).toBeCloseTo(30, 0);
    expect(after.y - before.y).toBeCloseTo(20, 0);
  });

  test("a one-finger drag at 1× is left to the page", async ({ page }) => {
    await touch(page, "touchstart", [[200, 120]]);
    expect(await touch(page, "touchmove", [[200, 60]])).toBe(false);
    await expect(viewport(page)).toHaveAttribute("data-zoom", "1");
  });

  test("a search pick pans a zoomed map to the park's pin", async ({ page }) => {
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(viewport(page)).toHaveAttribute("data-zoom", "4");
    await page.getByRole("combobox", { name: "Find a park" }).fill("acadia");
    await page.getByRole("option", { name: /Acadia/ }).click();
    await expect(page.getByRole("dialog", { name: "Acadia National Park" })).toBeVisible();
    await expect(pin(page, "acadia")).toBeAttached();
    const v = await box(page, "[data-zoom-viewport]");
    const p = centre(await box(page, '[data-pin="acadia"]'));
    expect(p.x).toBeGreaterThan(v.x);
    expect(p.x).toBeLessThan(v.x + v.width);
    expect(p.y).toBeGreaterThan(v.y);
    expect(p.y).toBeLessThan(v.y + v.height);
  });
});

test.describe("map zoom (desktop)", () => {
  test.skip(({ isMobile }) => isMobile, "desktop layout");

  test("has no zoom controls", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);
    await expect(page.getByRole("group", { name: "Map zoom" })).toBeHidden();
  });
});
