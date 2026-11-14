import { expect, test, type Page } from "@playwright/test";
import { seedCollection, storedSlugs } from "./helpers";

const hero = (page: Page, text: string) => page.getByText(text, { exact: true }).first();

/** Collects Zion from the map's search and dismisses the celebration. */
async function collectZionFromSearch(page: Page) {
  await page.getByRole("combobox", { name: "Find a park" }).fill("zion");
  await page.getByRole("option", { name: /Zion/ }).click();
  const card = page.getByRole("dialog", { name: "Zion National Park" });
  await card.getByRole("button", { name: "Collect" }).click();
}

test.describe("collect flow (desktop)", () => {
  test.skip(({ isMobile }) => isMobile, "desktop layout");

  test("search, collect, celebrate, persist, and show everywhere", async ({ page }) => {
    await page.goto("/");
    await expect(hero(page, "0 / 63")).toBeVisible();

    await collectZionFromSearch(page);
    const celebration = page.getByRole("dialog", { name: "Zion National Park" });
    await expect(celebration).toBeVisible();
    // The first park also unlocks the "First park" milestone, which is celebrated next.
    await celebration.getByRole("button", { name: "Continue" }).click();
    const milestone = page.getByRole("dialog", { name: "First park" });
    await expect(milestone).toBeVisible();
    await milestone.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await expect(hero(page, "1 / 63")).toBeVisible();
    await expect(page.getByRole("button", { name: "Zion National Park, collected", exact: true })).toBeVisible();

    await page.reload();
    await expect(hero(page, "1 / 63")).toBeVisible();

    await page.goto("/collection");
    await expect(page.getByRole("button", { name: /^✓ Collected\s*Zion/ })).toBeVisible();

    await page.goto("/parks/zion");
    await expect(page.getByText("Live park info is unavailable right now. Your collection is unaffected.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^✓ Collected/ }).first()).toBeVisible();
  });

  test("un-collecting returns the hero to 0 and shows no dialog", async ({ page }) => {
    await seedCollection(page, ["zion"]);
    await page.goto("/collection");
    const toggle = page.getByRole("button", { name: /^✓ Collected\s*Zion/ });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(page.getByRole("button", { name: /^Collect\s*Zion/ })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto("/");
    await expect(hero(page, "0 / 63")).toBeVisible();
    expect(await storedSlugs(page)).toEqual([]);
  });

  test("the celebration plays with motion enabled and can be dismissed", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, reducedMotion: "no-preference", viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto("/");
    await expect(hero(page, "0 / 63")).toBeVisible();
    await collectZionFromSearch(page);
    const celebration = page.getByRole("dialog", { name: "Zion National Park" });
    await expect(celebration).toBeVisible();
    await celebration.getByRole("button", { name: /^(Done|Continue)$/ }).click();
    await expect(celebration).toBeHidden();
    await context.close();
  });

  test("a second tab updates without a reload and shows no celebration", async ({ context }) => {
    const first = await context.newPage();
    const second = await context.newPage();
    await first.goto("/");
    await second.goto("/");
    await expect(hero(second, "0 / 63")).toBeVisible();
    await expect(hero(first, "0 / 63")).toBeVisible();

    await collectZionFromSearch(first);
    await expect(first.getByRole("dialog", { name: "Zion National Park" })).toBeVisible();

    await expect(hero(second, "1 / 63")).toBeVisible();
    await expect(second.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("collect flow (mobile)", () => {
  test.skip(({ isMobile }) => !isMobile, "phone layout");

  test("tab bar, sticky collect bar and the park drawer", async ({ page }) => {
    await page.goto("/");
    await expect(hero(page, "0 / 63")).toBeVisible();

    const tabBar = page.getByRole("navigation", { name: "Main" });
    await expect(tabBar).toBeVisible();
    await expect(tabBar.getByRole("link", { name: "Map" })).toBeVisible();
    await expect(tabBar.getByRole("link", { name: "Collection" })).toBeVisible();
    // The header's pill nav is hidden under 768px, so only the tab bar is a visible "Main" nav.
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(1);

    await page.getByRole("combobox", { name: "Find a park" }).fill("zion");
    await page.getByRole("option", { name: /Zion/ }).click();
    const drawer = page.getByRole("dialog", { name: "Zion National Park" });
    await expect(drawer).toBeVisible();
    await expect(page.locator('[data-slot="drawer-popup"]')).toBeVisible();
    await drawer.getByRole("button", { name: "Collect" }).click();
    await expect(page.getByRole("dialog", { name: "Zion National Park" }).getByText("Patch collected")).toBeVisible();
  });

  test("the park page has a sticky Collect bar", async ({ page }) => {
    await page.goto("/parks/zion");
    const collect = page.getByRole("button", { name: /^Collect\s*Zion/ });
    await expect(collect).toBeVisible();
    await collect.click();
    await expect(page.getByRole("dialog", { name: "Zion National Park" })).toBeVisible();
  });
});

test.describe("both layouts", () => {
  test("a corrupt stored collection still renders 0 / 63 with no error overlay", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("parks-collector:v1", "{oops"));
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(hero(page, "0 / 63")).toBeVisible();
    await expect(page.locator("nextjs-portal")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("no hydration warnings with a stored collection, across reloads", async ({ page }) => {
    const messages: string[] = [];
    page.on("console", (m) => messages.push(m.text()));
    page.on("pageerror", (e) => messages.push(e.message));
    await seedCollection(page, ["zion", "acadia"]);
    await page.goto("/");
    await expect(hero(page, "2 / 63")).toBeVisible();
    await page.reload();
    await expect(hero(page, "2 / 63")).toBeVisible();
    await page.goto("/collection");
    await expect(page.getByRole("button", { name: /^✓ Collected\s*Zion/ })).toBeVisible();
    expect(messages.filter((m) => /hydrat/i.test(m))).toEqual([]);
  });

  for (const path of ["/parks/zoin", "/parks/ZION"]) {
    test(`${path} is a 404 with a way back`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "Park not found" })).toBeVisible();
      await page.getByRole("link", { name: "Back to the map" }).click();
      await expect(page).toHaveURL("/");
      await expect(hero(page, "0 / 63")).toBeVisible();
    });
  }

  test("completed states fill with park art or stitched green", async ({ page }) => {
    await seedCollection(page, ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion", "acadia"]);
    await page.goto("/");
    await expect(page.locator('path[data-fips="49"]')).toHaveAttribute("data-fill", "art");
    await expect(page.locator('[data-art-fips="49"] image').first()).toHaveAttribute("href", /\/patches\/zion\.webp$/);
    await expect(page.locator('path[data-fips="23"]')).toHaveAttribute("data-fill", "stitched");
  });

  test("health endpoint and noindex", async ({ page, request }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });

    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/Disallow:\s*\//);

    await page.goto("/");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
