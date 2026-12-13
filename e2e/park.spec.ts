import { expect, test } from "@playwright/test";
import { waitForHydration } from "./helpers";

// e2e runs without the NPS key, so this is the no-key park page: static parts only.
test("a park page without live info shows the outline and the note, and no jump bar", async ({ page }) => {
  await page.goto("/parks/yosemite");
  await waitForHydration(page);
  // One outline per layout (desktop beside the facts, phones under them); exactly one is visible.
  await expect(page.getByRole("img", { name: "Outline of Yosemite National Park" }).filter({ visible: true })).toHaveCount(1);
  await expect(page.getByText("Live park info is unavailable right now. Your collection is unaffected.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "On this page" })).toHaveCount(0);
});
