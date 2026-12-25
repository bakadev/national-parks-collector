import { expect, test, type Page } from "@playwright/test";
import { NAME, seedCollection, signIn, storedSlugs, uniqueEmail, waitForHydration } from "./helpers";

const UTAH = ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"];
// encodeShare(UTAH): see src/lib/share.ts.
const UTAH_LINK = "/share?c=1hAMAAAAAAEA&n=Travis";

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" });
const link = (page: Page) => page.getByRole("textbox", { name: "Link" });
const sharedHeading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

/** Every patch keeps its shape, 100 wide to 120 tall, however it is scaled. */
async function expectPatchShapes(page: Page) {
  const ratios = await page.getByRole("main").evaluate((main) =>
    [...main.querySelectorAll('[role="img"][aria-label$=" patch"]')].flatMap((el) => {
      const { width, height } = el.getBoundingClientRect();
      return height > 0 ? [width / height] : [];
    }),
  );
  expect(ratios.length).toBeGreaterThan(0);
  for (const ratio of ratios) expect(Math.abs(ratio / (100 / 120) - 1)).toBeLessThan(0.01);
}

test.describe("sharing", { tag: "@webkit" }, () => {
  test("a guest names, copies and sends a snapshot from the Share tab", async ({ page, browser, baseURL }) => {
    await seedCollection(page, UTAH);
    await page.goto("/");
    await waitForHydration(page);
    await nav(page).getByRole("link", { name: "Share" }).click();
    await expect(sharedHeading(page, "Share your collection")).toBeVisible();
    await expect(nav(page).getByRole("link", { name: "Share" })).toHaveAttribute("aria-current", "page");
    await page.getByRole("textbox", { name: /^Your name/ }).fill("Travis");
    await expect(page.getByRole("img", { name: "Travis’s collection. 5 of 63 national parks" })).toBeVisible();
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
    const sent = new URL(await link(page).inputValue());
    expect(sent.pathname + sent.search).toBe(UTAH_LINK);

    const friend = await browser.newContext({ baseURL, reducedMotion: "reduce" });
    try {
      const theirs = await friend.newPage();
      await theirs.goto(sent.href);
      await expect(sharedHeading(theirs, "Travis’s collection")).toBeVisible();
      await expectPatchShapes(theirs);
    } finally {
      await friend.close();
    }
  });

  test("a live link opens on Copy, hides what is switched off, and closes with sharing", async ({ page, playwright, baseURL }) => {
    test.slow();
    await signIn(page, uniqueEmail());
    // Planted: a year and a wishlist park that must never reach anyone else.
    for (const [i, slug] of UTAH.entries()) {
      const res = await page.request.put(`/api/me/collection/${slug}`, { data: { collectedAt: `2019-03-0${i + 1}T12:34:56.000Z` } });
      expect(res.ok()).toBe(true);
    }
    expect((await page.request.put("/api/me/wishlist/glacier", { data: {} })).ok()).toBe(true);
    // Someone with no session of their own.
    const visitor = await playwright.request.newContext({ baseURL });
    try {
      await page.goto("/share");
      await waitForHydration(page);
      await expect(page.getByRole("img", { name: `${NAME}’s collection. 5 of 63 national parks` })).toBeVisible();
      const live = new URL(await link(page).inputValue());
      expect(live.pathname).toMatch(/^\/c\/[A-Za-z0-9_-]{10}$/);
      const read = async () => (await visitor.get(live.pathname)).text();
      const picture = async () => (await visitor.get(`${live.pathname}/image`)).status();

      // Looking around leaves it closed.
      await page.getByRole("radio", { name: "State", exact: true }).click();
      await page.getByRole("tab", { name: "Your page" }).click();
      const preview = page.getByRole("region", { name: "Preview of your shared page" });
      await expect(preview).toContainText(`${NAME}’s collection`);
      await expectPatchShapes(page);
      expect(await read()).toContain("This collection isn’t shared");
      expect(await picture()).toBe(404);

      await page.getByRole("button", { name: "Copy link" }).click();
      const sharing = page.getByRole("switch", { name: "Sharing" });
      await expect(sharing).toBeChecked();
      expect(new URL(await link(page).inputValue()).search).toBe("?f=state-ut");
      const open = await read();
      expect(open).toContain(`${NAME}’s collection`);
      expect(open).not.toContain("2019");
      expect(open).not.toMatch(/collectedAt|want to go|wishlist/i);
      expect(await picture()).toBe(200);

      const saved = page.waitForResponse((r) => r.url().endsWith("/api/me/share") && r.request().method() === "PATCH" && r.ok());
      await page.getByRole("switch", { name: "Your name" }).click();
      await saved;
      await expect(preview).not.toContainText(NAME);
      expect(await read()).not.toContain(NAME.split(" ")[0]);

      await sharing.click();
      await page.getByRole("dialog", { name: "Turn off sharing?" }).getByRole("button", { name: "Turn off" }).click();
      await expect(page.getByRole("button", { name: "Turn on sharing" })).toBeVisible();
      expect(await read()).toContain("This collection isn’t shared");
      expect(await picture()).toBe(404);

      await page.getByRole("button", { name: "Turn on sharing" }).click();
      await expect(sharing).toBeChecked();
      expect(await read()).toContain('href="/parks/zion"');
      expect(new URL(await link(page).inputValue()).pathname).toBe(live.pathname);
    } finally {
      await visitor.dispose();
    }
  });

  test("Share on a celebration opens with that park chosen", async ({ page }) => {
    await signIn(page, uniqueEmail());
    await page.goto("/parks/zion");
    await waitForHydration(page);
    // Collect only once the session is known, so Zion goes to the account, not the guest copy.
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
    const saved = page.waitForResponse((r) => r.url().endsWith("/api/me/collection/zion") && r.request().method() === "PUT" && r.ok());
    await page.getByRole("button", { name: /^Collect/ }).first().click();
    await saved;
    await page.getByRole("dialog", { name: "Zion National Park" }).getByRole("link", { name: "Share" }).click();
    await expect(page).toHaveURL(/\/share\?f=park-zion$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("radio", { name: "Zion", exact: true })).toBeChecked();
    await expect(page.getByRole("img", { name: `Zion, collected by ${NAME}. 1 of 63 national parks` })).toBeVisible();
  });

  test("the shared page shows that collection only, view-only, in the server HTML", async ({ page, request }) => {
    // The visitor has their own, different collection.
    await seedCollection(page, ["acadia"]);
    await page.goto(UTAH_LINK);
    await waitForHydration(page);

    await expect(page).toHaveTitle(/Travis’s collection/);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      "content",
      "5 of 63 national parks",
    );
    await expect(page.getByText("5 of 63 parks")).toBeVisible();

    const patches = page.getByRole("region", { name: "Patches" });
    await expect(patches.getByRole("link")).toHaveCount(5);
    await expect(patches.getByRole("link", { name: /Zion/ })).toBeVisible();
    await expect(patches.getByRole("link", { name: /Acadia/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Collect/ })).toHaveCount(0);

    const milestones = page.getByRole("region", { name: "Milestones earned" });
    await expect(milestones.getByText("Mighty 5")).toBeVisible();
    await expect(milestones.getByRole("listitem")).toHaveCount(2);

    // The map shows the shared parks, and Utah complete.
    await expect(page.locator('[data-pin="zion"]')).toHaveAccessibleName(/, collected$/);
    await expect(page.locator('[data-pin="acadia"]')).toHaveAccessibleName(/not yet collected$/);
    await expect(page.locator('[data-fips="49"][data-fill]').first()).toBeAttached();

    // A pin's card has no Collect button.
    await page.locator('[data-pin="zion"]').click();
    const card = page.getByRole("dialog", { name: "Zion National Park" });
    await expect(card.getByRole("link", { name: "View park →" })).toBeVisible();
    await expect(card.getByRole("button", { name: /Collect/ })).toHaveCount(0);

    // The visitor's own collection is untouched.
    expect(await storedSlugs(page)).toEqual(["acadia"]);

    // No JavaScript needed: the patches are in the HTML.
    const html = await (await request.get(UTAH_LINK)).text();
    expect(html).toContain('href="/parks/zion"');
    expect(html).toContain("Travis’s collection");
    expect(html).not.toContain('href="/parks/acadia"');
  });

  test("a broken or empty link says so", async ({ page }) => {
    for (const path of ["/share?c=", "/share?c=nope", "/share?c=1AAAAAAAAAAA"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "This link doesn’t work" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Go to the map" })).toBeVisible();
    }
  });

  test("nothing collected yet is an invitation, not an error", async ({ page }) => {
    await page.goto("/share");
    await expect(sharedHeading(page, "Nothing to share yet")).toBeVisible();
    await page.getByRole("link", { name: "Open the map" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
