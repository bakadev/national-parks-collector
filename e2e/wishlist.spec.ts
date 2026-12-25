import { expect, test, type Page } from "@playwright/test";
import { closeFirstParkCelebration, NAME, signIn, uniqueEmail, waitForHydration } from "./helpers";

// Needs the webServer's E2E_AUTH=1 (playwright.config.ts). Google is never called.

/** The park page has two (header and phone bar); only the one for this width is in the accessibility tree. */
const bookmark = (page: Page, park: string) => page.getByRole("button", { name: `Want to go ${park}` });
const section = (page: Page) => page.getByRole("region", { name: "Want to go", exact: true });
const pin = (page: Page, state: string) => page.getByRole("button", { name: `Zion National Park, ${state}`, exact: true });
const patches = (page: Page) => page.getByRole("region", { name: "Patches" }).getByRole("listitem");

async function open(page: Page, path: string) {
  await page.goto(path);
  await waitForHydration(page);
}

const saved = (page: Page, method: string, path: string) =>
  page.waitForResponse((r) => r.url().endsWith(path) && r.request().method() === method && r.ok());

test.describe("want to go", { tag: "@webkit" }, () => {
  test("a listed park shows on the map, home and collection, stays private, and leaves once collected", async ({ page, browser, baseURL }) => {
    test.slow();
    await signIn(page, uniqueEmail());

    // Added from its own page.
    await open(page, "/parks/zion");
    const put = saved(page, "PUT", "/api/me/wishlist/zion");
    await bookmark(page, "Zion").click();
    await expect(bookmark(page, "Zion")).toHaveAttribute("aria-pressed", "true");
    await put;

    // On the map and in the home section, and still there after a reload.
    await open(page, "/");
    for (let i = 0; i < 2; i++) {
      await expect(pin(page, "want to go")).toBeVisible();
      await expect(section(page).getByRole("listitem")).toHaveCount(1);
      await expect(section(page).getByRole("link", { name: "Zion" })).toHaveAttribute("href", "/parks/zion");
      await page.reload();
      await waitForHydration(page);
    }

    // In the collection filter.
    await section(page).getByRole("link", { name: "See all →" }).click();
    await expect(page).toHaveURL(/\/collection\?show=wishlist$/);
    await expect(patches(page)).toHaveCount(1);

    // Never on the shared page, whoever opens it.
    const share = await page.request.patch("/api/me/share", { data: { use: true } });
    const { code } = await share.json();
    expect(code).toMatch(/^[A-Za-z0-9_-]{10}$/);
    const visitor = await browser.newContext({ baseURL, reducedMotion: "reduce" });
    try {
      const shared = await visitor.newPage();
      await open(shared, `/c/${code}`);
      await expect(shared.getByRole("heading", { level: 1, name: `${NAME}’s collection` })).toBeVisible();
      await expect(pin(shared, "not yet collected")).toBeVisible();
      expect(await shared.content()).not.toMatch(/want to go|wishlist/i);
    } finally {
      await visitor.close();
    }

    // Collecting it takes it off everywhere.
    const collected = saved(page, "PUT", "/api/me/collection/zion");
    await patches(page).getByRole("button", { name: /^Collect\s*Zion/ }).click();
    await collected;
    await closeFirstParkCelebration(page, "Zion");
    await expect(page.getByText("Nothing here yet. Tap the bookmark on any park to save it.")).toBeVisible();
    await open(page, "/");
    await expect(pin(page, "collected")).toBeVisible();
    await expect(section(page).getByText("Tap the bookmark on any park to save it here.")).toBeVisible();
  });

  test("a guest is asked to sign up, and the park they tapped is saved once they do", async ({ page }) => {
    test.slow();
    await open(page, "/");
    await expect(section(page).getByRole("button", { name: "Sign up free" })).toBeVisible();

    await open(page, "/parks/zion");
    await bookmark(page, "Zion").click();
    const prompt = page.getByRole("dialog", { name: "Save Zion for later" });
    await expect(prompt).toBeVisible();
    await prompt.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(bookmark(page, "Zion")).toHaveAttribute("aria-pressed", "false");

    // What "Continue with Google" leaves behind, without going to Google.
    await page.evaluate(() =>
      sessionStorage.setItem("parks-collector:wishlist-intent", JSON.stringify({ slug: "zion", at: Date.now() })),
    );
    await signIn(page, uniqueEmail());
    const put = saved(page, "PUT", "/api/me/wishlist/zion");
    await open(page, "/");
    await put;
    await expect(section(page).getByRole("listitem")).toHaveCount(1);

    // Only once: removing it isn't undone by the next load.
    await open(page, "/parks/zion");
    const removed = saved(page, "DELETE", "/api/me/wishlist/zion");
    await bookmark(page, "Zion").click();
    await removed;
    await open(page, "/");
    await expect(section(page).getByText("Tap the bookmark on any park to save it here.")).toBeVisible();
    await expect(pin(page, "not yet collected")).toBeVisible();
  });
});
