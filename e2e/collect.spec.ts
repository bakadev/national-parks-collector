import { expect, test, type Page } from "@playwright/test";
import { HYDRATION_RE, STORAGE_KEY, seedCollection, storedSlugs, waitForHydration } from "./helpers";

const hero = (page: Page, text: string) => page.getByText(text, { exact: true }).first();

/** Collects Zion from the map's search and dismisses the celebration. */
async function collectZionFromSearch(page: Page) {
  await waitForHydration(page);
  await page.getByRole("combobox", { name: "Find a park" }).fill("zion");
  await page.getByRole("option", { name: /Zion/ }).click();
  const card = page.getByRole("dialog", { name: "Zion National Park" });
  await card.getByRole("button", { name: /^Collect\s*Zion/ }).click();
}

/** After the first park's celebration, guests get the one-time sign-up sheet; dismiss it. */
async function dismissSignUpSheet(page: Page) {
  const sheet = page.getByRole("dialog", { name: "Zion National Park is in your collection" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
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
    await dismissSignUpSheet(page);

    await expect(hero(page, "1 / 63")).toBeVisible();
    await expect(page.getByRole("button", { name: "Zion National Park, collected", exact: true })).toBeVisible();

    await page.reload();
    await expect(hero(page, "1 / 63")).toBeVisible();

    await page.goto("/collection");
    await expect(page.getByRole("button", { name: /^✓ Collected\s*Zion/ })).toBeVisible();

    await page.goto("/parks/zion");
    await waitForHydration(page);
    await expect(page.getByText("Live park info is unavailable right now. Your collection is unaffected.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^✓ Collected/ }).first()).toBeVisible();
  });

  test("un-collecting returns the hero to 0 and shows no dialog", async ({ page }) => {
    await seedCollection(page, ["zion"]);
    await page.goto("/collection");
    await waitForHydration(page);
    const toggle = page.getByRole("button", { name: /^✓ Collected\s*Zion/ });
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    // Wait for positive signals that the un-collect landed before asserting that nothing else appeared.
    const after = page.getByRole("button", { name: /^Collect\s*Zion/ });
    await expect(after).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("heading", { level: 1, name: "0 of 63 patches" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto("/");
    await waitForHydration(page);
    await expect(hero(page, "0 / 63")).toBeVisible();
    expect(await storedSlugs(page)).toEqual([]);
  });

  test("collecting again after an un-collect celebrates again", async ({ page }) => {
    await page.goto("/");
    await collectZionFromSearch(page);
    const celebration = page.getByRole("dialog", { name: "Zion National Park" });
    await expect(celebration).toBeVisible();
    await celebration.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("dialog", { name: "First park" }).getByRole("button", { name: "Done" }).click();
    await dismissSignUpSheet(page);

    await page.goto("/collection");
    await waitForHydration(page);
    await page.getByRole("button", { name: /^✓ Collected\s*Zion/ }).click();
    await expect(page.getByRole("button", { name: /^Collect\s*Zion/ })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.getByRole("button", { name: /^Collect\s*Zion/ }).click();
    await expect(page.getByRole("dialog", { name: "Zion National Park" })).toBeVisible();
  });

  test.describe("with motion allowed", () => {
    test.use({ reducedMotion: "no-preference" });

    test("closing the celebration fades the scrim out without snapping back", async ({ page }) => {
      // The sign-up sheet has its own overlay; it has already been shown twice, so it stays out of the way.
      await page.addInitScript(() => localStorage.setItem("parks-collector:nudge-sheet", "2"));
      await page.goto("/");
      await collectZionFromSearch(page);
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("button", { name: "Continue" })).toBeVisible();
      // Preflight resets buttons to the default cursor; the global base rule restores the pointer.
      await expect(dialog.getByRole("button", { name: "Continue" })).toHaveCSS("cursor", "pointer");
      await dialog.getByRole("button", { name: "Continue" }).click();
      const done = page.getByRole("dialog", { name: "First park" }).getByRole("button", { name: "Done" });
      await expect(done).toBeVisible();
      await page.waitForTimeout(800); // let the entrance finish

      // Sample the overlay's opacity on every frame until it leaves the DOM.
      await page.evaluate(() => {
        const w = window as unknown as { __series: number[]; __closed: boolean };
        w.__series = [];
        w.__closed = false;
        const tick = () => {
          const overlay = document.querySelector('[data-slot="dialog-overlay"]');
          if (!overlay) {
            w.__closed = true;
            return;
          }
          w.__series.push(Number(getComputedStyle(overlay).opacity));
          requestAnimationFrame(tick);
        };
        tick();
      });
      await done.click();
      await page.waitForFunction(() => (window as unknown as { __closed: boolean }).__closed);
      const series = await page.evaluate(() => (window as unknown as { __series: number[] }).__series);

      expect(Math.min(...series)).toBeLessThan(0.5); // it did fade
      // Once it starts to fall it must never rise again (small tolerance for rounding).
      for (let i = 1; i < series.length; i++) expect(series[i]).toBeLessThanOrEqual(series[i - 1] + 0.02);
    });

    test("the celebration plays and can be dismissed", async ({ page }) => {
      await page.goto("/");
      await expect(hero(page, "0 / 63")).toBeVisible();
      await collectZionFromSearch(page);
      const celebration = page.getByRole("dialog", { name: "Zion National Park" });
      await expect(celebration).toBeVisible();
      await celebration.getByRole("button", { name: /^(Done|Continue)$/ }).click();
      await expect(celebration).toBeHidden();
    });
  });

  test("a second tab updates without a reload and shows no celebration", async ({ context }) => {
    const first = await context.newPage();
    const second = await context.newPage();
    await first.goto("/");
    await second.goto("/");
    await waitForHydration(first);
    await waitForHydration(second);
    await expect(hero(second, "0 / 63")).toBeVisible();
    await expect(hero(first, "0 / 63")).toBeVisible();

    await collectZionFromSearch(first);
    await expect(first.getByRole("dialog", { name: "Zion National Park" })).toBeVisible();

    await expect(hero(second, "1 / 63")).toBeVisible();
    await expect(second.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("collect flow (mobile)", { tag: "@webkit" }, () => {
  test.skip(({ isMobile }) => !isMobile, "phone layout");

  test("tab bar, sticky collect bar and the park drawer", async ({ page }) => {
    await page.goto("/");
    await waitForHydration(page);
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
    await drawer.getByRole("button", { name: /^Collect\s*Zion/ }).click();
    await expect(page.getByRole("dialog", { name: "Zion National Park" }).getByText("Patch collected")).toBeVisible();
  });

  test("the park page has a sticky Collect bar", async ({ page }) => {
    await page.goto("/parks/zion");
    await waitForHydration(page);
    const collect = page.getByRole("button", { name: /^Collect\s*Zion/ });
    await expect(collect).toBeVisible();
    await collect.click();
    await expect(page.getByRole("dialog", { name: "Zion National Park" })).toBeVisible();
  });
});

test.describe("both layouts", () => {
  const corrupt: Array<[string, string]> = [
    ["unparseable JSON", "{oops"],
    ["an unknown version", JSON.stringify({ version: 2 })],
    ["an unknown park slug", JSON.stringify({ version: 1, parks: { narnia: { collectedAt: "x" } } })],
  ];
  for (const [label, value] of corrupt) {
    test(`a stored collection with ${label} loads as empty and the app still works`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(
        ([key, v]) => {
          if (sessionStorage.getItem("seeded") === null) {
            sessionStorage.setItem("seeded", "1");
            localStorage.setItem(key, v);
          }
        },
        [STORAGE_KEY, value],
      );
      await page.goto("/");
      await waitForHydration(page);
      await expect(hero(page, "0 / 63")).toBeVisible();

      // Only a working, hydrated app can do this.
      await collectZionFromSearch(page);
      await expect(hero(page, "1 / 63")).toBeVisible();
      const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), STORAGE_KEY);
      expect(stored.version).toBe(1);
      expect(Object.keys(stored.parks)).toContain("zion");
      expect(errors).toEqual([]);
    });
  }

  test("no hydration errors with a stored collection, across reloads", async ({ page }) => {
    // Listeners first: the production build reports mismatches as minified React errors.
    const errors: string[] = [];
    const messages: string[] = [];
    page.on("console", (m) => messages.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await seedCollection(page, ["zion", "acadia"]);
    await page.goto("/");
    await waitForHydration(page);
    await expect(hero(page, "2 / 63")).toBeVisible();
    await page.reload();
    await waitForHydration(page);
    await expect(hero(page, "2 / 63")).toBeVisible();
    await page.goto("/collection");
    await waitForHydration(page);
    await expect(page.getByRole("button", { name: /^✓ Collected\s*Zion/ })).toBeVisible();
    expect(errors).toEqual([]);
    expect(messages.filter((m) => HYDRATION_RE.test(m))).toEqual([]);
  });

  test("the server HTML never shows the stored collection", async ({ request }) => {
    // The server cannot see localStorage, so even for a visitor with a collection the first HTML is "not collected".
    // Visible text only: React separates adjacent text nodes with comments, and tags carry attributes.
    const textOf = async (path: string) =>
      (await (await request.get(path)).text()).replace(/<!--.*?-->/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    const home = await textOf("/");
    expect(home).toContain("0 / 63");
    expect(home).not.toContain("✓ Collected");
    const collection = await textOf("/collection");
    expect(collection).toContain("0 of 63 patches");
    expect(collection).not.toContain("✓ Collected");
  });

  test("/parks/ ends at a 404 page", async ({ page }) => {
    const response = await page.goto("/parks/");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Park not found" })).toBeVisible();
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

  test("completed states fill with park art, small states keep their badge", { tag: "@webkit" }, async ({ page }) => {
    await seedCollection(page, ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion", "acadia"]);
    await page.goto("/");
    await waitForHydration(page);
    await expect(page.locator('path[data-fips="49"]')).toHaveAttribute("data-fill", "art");
    // Arches is collected first, so it's Utah's featured art.
    await expect(page.locator('[data-art-fips="49"] image').first()).toHaveAttribute("href", /\/patches\/arches\.webp$/);
    // The art must actually paint: a loaded image with a real size, not just an attribute.
    const art = page.locator('[data-art-fips="49"] image').first();
    await expect(art).toBeVisible();
    const box = await art.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(0);
    expect(box?.height ?? 0).toBeGreaterThan(0);
    // Small states get their art too (Maine via Acadia), with the star badge kept on top.
    await expect(page.locator('path[data-fips="23"]')).toHaveAttribute("data-fill", "art");
    await expect(page.locator('[data-art-fips="23"] image').first()).toHaveAttribute("href", /\/patches\/acadia\.webp$/);
    await expect(page.locator('[data-badge-fips="23"]')).toBeVisible();
  });

  test("health endpoint and noindex", async ({ page, request }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });

    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/^Disallow:\s*\/\s*$/m);

    await page.goto("/");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
