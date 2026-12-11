import { expect, test, type Page } from "@playwright/test";
import { STORAGE_KEY, waitForHydration } from "./helpers";

// Needs the webServer's E2E_AUTH=1 (playwright.config.ts). Google is never called.

/** A fresh email per test run, so reruns and parallel workers never share an account. */
const uniqueEmail = () => `e2e-${test.info().workerIndex}-${Date.now()}@example.test`;

const NAME = "Rae Ranger";

/** Signs in through the test-only route with the page's request context, so the session cookie lands in the browser. */
async function signIn(page: Page, email: string) {
  const res = await page.request.post("/api/test/sign-in", { data: { email, name: NAME } });
  expect(res.status()).toBe(200);
}

const collected = (page: Page, park: string) => page.getByRole("button", { name: new RegExp(`^✓ Collected\\s*${park}`) });
const notCollected = (page: Page, park: string) => page.getByRole("button", { name: new RegExp(`^Collect\\s*${park}`) });

/** Every parks-collector key that holds guest or not-yet-merged parks. */
const guestKeys = (page: Page) =>
  page.evaluate(
    (key) => Object.keys(localStorage).filter((k) => k === key || k.startsWith("parks-collector:pending-merge:")),
    STORAGE_KEY,
  );

/** Steps through a first park's celebration: the park, then the "First park" milestone. */
async function closeFirstParkCelebration(page: Page, park: string) {
  await page.getByRole("dialog", { name: `${park} National Park` }).getByRole("button", { name: "Continue" }).click();
  await page.getByRole("dialog", { name: "First park" }).getByRole("button", { name: "Done" }).click();
}

const DISCARDED_NOTE = "You already have a collection, so parks picked while signed out weren’t added.";

test.describe("accounts", { tag: "@webkit" }, () => {
  test("guest nudges, sign-in merge, a second browser, live sharing and sign-out", async ({ page, browser, baseURL }) => {
    test.slow();
    const email = uniqueEmail();

    // A guest collects Zion: the strip is there, and the sheet follows the celebration.
    await page.goto("/collection");
    await waitForHydration(page);
    await expect(page.getByRole("region", { name: "Save your collection" })).toBeVisible();
    await notCollected(page, "Zion").click();
    await page.getByRole("dialog", { name: "Zion National Park" }).getByRole("button", { name: "Continue" }).click();
    await page.getByRole("dialog", { name: "First park" }).getByRole("button", { name: "Done" }).click();
    const sheet = page.getByRole("dialog", { name: "Zion National Park is in your collection" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await guestKeys(page)).toEqual([STORAGE_KEY]);

    // Signing in merges Zion into the account and clears the guest copy.
    await signIn(page, email);
    await page.reload();
    await waitForHydration(page);
    await expect(collected(page, "Zion")).toBeVisible();
    await expect(page.getByRole("region", { name: "Save your collection" })).toHaveCount(0);
    await expect.poll(() => guestKeys(page)).toEqual([]);
    await page.reload();
    await expect(collected(page, "Zion")).toBeVisible();

    // Arches, collected signed in, is saved to the account.
    const saved = page.waitForResponse(
      (r) => r.url().endsWith("/api/me/collection/arches") && r.request().method() === "PUT" && r.ok(),
    );
    await notCollected(page, "Arches").click();
    await saved;
    // A second park unlocks no milestone, so its celebration is a single step.
    await page.getByRole("dialog", { name: "Arches National Park" }).getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(collected(page, "Arches")).toBeVisible();

    // Another browser, signed in as the same person, sees both parks.
    const other = await browser.newContext({ baseURL, reducedMotion: "reduce" });
    try {
      const otherPage = await other.newPage();
      await signIn(otherPage, email);
      await otherPage.goto("/collection");
      await waitForHydration(otherPage);
      await expect(collected(otherPage, "Zion")).toBeVisible();
      await expect(collected(otherPage, "Arches")).toBeVisible();
      await expect(otherPage.getByRole("heading", { level: 1, name: "2 of 63 patches" })).toBeVisible();
    } finally {
      await other.close();
    }

    // The share dialog's live link shows the name and both parks.
    await page.getByRole("button", { name: "Share", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Share your collection" });
    const link = dialog.getByLabel("Link");
    await expect(link).toHaveValue(/\/c\/[A-Za-z0-9_-]{10}$/);
    const sharePath = new URL(await link.inputValue()).pathname;
    await page.goto(sharePath);
    await expect(page.getByRole("heading", { level: 1, name: `${NAME}’s collection` })).toBeVisible();
    const patches = page.getByRole("region", { name: "Patches" });
    await expect(patches.getByRole("link")).toHaveCount(2);
    await expect(patches.getByRole("link", { name: /Zion/ })).toBeVisible();
    await expect(patches.getByRole("link", { name: /Arches/ })).toBeVisible();

    // Turning sharing off on /account takes the link down.
    await page.goto("/account");
    await waitForHydration(page);
    const toggle = page.getByRole("switch", { name: "Share my collection" });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toBeEnabled();
    await page.goto(sharePath);
    await expect(page.getByRole("heading", { level: 1, name: "This collection isn’t shared" })).toBeVisible();

    // Signing out leaves this browser with an empty guest collection.
    await page.goto("/account");
    await waitForHydration(page);
    await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    await page.goto("/collection");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { level: 1, name: "0 of 63 patches" })).toBeVisible();
    await expect(notCollected(page, "Zion")).toBeVisible();
    await expect(page.getByRole("region", { name: "Save your collection" })).toBeVisible();
  });

  test("signing into an existing account leaves it unchanged and discards the guest parks", async ({ page }) => {
    test.slow();
    const email = uniqueEmail();

    // An account collects Arches, then signs out.
    await signIn(page, email);
    await page.goto("/collection");
    await waitForHydration(page);
    // Collect only once the session is known, so Arches goes to the account, not the guest copy.
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
    const saved = page.waitForResponse(
      (r) => r.url().endsWith("/api/me/collection/arches") && r.request().method() === "PUT" && r.ok(),
    );
    await notCollected(page, "Arches").click();
    await saved;
    await closeFirstParkCelebration(page, "Arches");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto("/account");
    await waitForHydration(page);
    await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((url) => url.pathname === "/");

    // Signed out, the same browser collects Zion as a guest.
    await page.goto("/collection");
    await waitForHydration(page);
    await expect(page.getByRole("heading", { level: 1, name: "0 of 63 patches" })).toBeVisible();
    await notCollected(page, "Zion").click();
    await closeFirstParkCelebration(page, "Zion");
    const sheet = page.getByRole("dialog", { name: "Zion National Park is in your collection" });
    await sheet.getByRole("button", { name: "Not now" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(collected(page, "Zion")).toBeVisible();
    expect(await guestKeys(page)).toEqual([STORAGE_KEY]);

    // Signing back in: the account keeps Arches only, Zion is dropped with a note.
    const merge = page.waitForResponse((r) => r.url().endsWith("/api/me/collection/merge"));
    await signIn(page, email);
    await page.reload();
    expect((await merge).status()).toBe(409);
    await waitForHydration(page);
    await expect(page.getByText(DISCARDED_NOTE)).toBeVisible();
    await expect(collected(page, "Arches")).toBeVisible();
    await expect(notCollected(page, "Zion")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "1 of 63 patches" })).toBeVisible();
    await expect.poll(() => guestKeys(page)).toEqual([]);

    // Nothing comes back on a reload.
    await page.reload();
    await waitForHydration(page);
    await expect(collected(page, "Arches")).toBeVisible();
    await expect(notCollected(page, "Zion")).toBeVisible();
  });
});
