import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail, waitForHydration } from "./helpers";

test("on desktop every page is as wide as the map page, and the share page's toggles line up", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop layout");
  await page.setViewportSize({ width: 1600, height: 900 });
  await signIn(page, uniqueEmail());
  expect((await page.request.put("/api/me/collection/zion", { data: { collectedAt: "2024-01-01T00:00:00.000Z" } })).ok()).toBe(true);

  for (const path of ["/", "/collection", "/parks/zion", "/privacy", "/account", "/share"]) {
    await page.goto(path);
    await waitForHydration(page);
    if (path === "/share") await expect(page.getByRole("tab", { name: "In a message" })).toBeVisible();
    if (path === "/account") await expect(page.getByRole("heading", { name: "Your collection" })).toBeVisible();
    const box = await page.getByRole("heading", { level: 1 }).evaluate((h1) => {
      // The outermost box around the title that is narrower than the window: the page's column.
      let column: Element = h1;
      for (let el: Element | null = h1; el; el = el.parentElement) {
        if (el.getBoundingClientRect().width < window.innerWidth - 100) column = el;
      }
      const { left, width } = column.getBoundingClientRect();
      return { left, width };
    });
    expect({ path, ...box }).toEqual({ path, left: 140, width: 1320 });
  }

  const show = await page.getByRole("radiogroup", { name: "Show off" }).boundingBox();
  const preview = await page.getByRole("tablist", { name: "Preview" }).locator("..").boundingBox();
  expect(Math.abs(show!.y - preview!.y)).toBeLessThanOrEqual(1);
});
