import { expect, test } from "@playwright/test";
import { seedCollection, storedSlugs, waitForHydration } from "./helpers";

const UTAH = ["arches", "bryce-canyon", "canyonlands", "capitol-reef", "zion"];
// encodeShare(UTAH): see src/lib/share.ts.
const UTAH_LINK = "/share?c=1hAMAAAAAAEA&n=Travis";

test.describe("sharing", { tag: "@webkit" }, () => {
  test("the Share dialog builds a link that opens the shared page", async ({ page }) => {
    await seedCollection(page, UTAH);
    await page.goto("/collection");
    await waitForHydration(page);
    await page.getByRole("button", { name: "Share", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Share your collection" });
    await dialog.getByLabel(/Your name/).fill("Travis");
    const link = await dialog.getByLabel("Link").inputValue();
    expect(new URL(link).pathname + new URL(link).search).toBe(UTAH_LINK);

    await page.goto(link);
    await expect(page.getByRole("heading", { level: 1, name: "Travis’s collection" })).toBeVisible();
  });

  test("the shared page shows that collection only, view-only, in the server HTML", async ({ page, request }) => {
    // The visitor has their own, different collection.
    await seedCollection(page, ["acadia"]);
    await page.goto(UTAH_LINK);
    await waitForHydration(page);

    await expect(page).toHaveTitle(/Travis’s collection/);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      "content",
      /5 of 63 national parks collected · 1 of 32 states complete/,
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
    for (const path of ["/share", "/share?c=nope", "/share?c=1AAAAAAAAAAA"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "This link doesn’t work" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Go to the map" })).toBeVisible();
    }
  });

  test("Share is also in the More menu", async ({ page }) => {
    await seedCollection(page, ["zion"]);
    await page.goto("/");
    await waitForHydration(page);
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: "Share collection" }).click();
    await expect(page.getByRole("dialog", { name: "Share your collection" }).getByLabel("Link")).toHaveValue(/\/share\?c=1/);
  });
});
