import { expect, test, type Page } from "@playwright/test";

export const STORAGE_KEY = "parks-collector:v1";

/** Resolves once React has hydrated: the collection provider sets <body data-hydrated> in an effect. */
export async function waitForHydration(page: Page) {
  await page.locator("body[data-hydrated='true']").waitFor({ state: "attached" });
}

/** Seeds the collection before the app loads; only on the first navigation, so reloads keep state. */
export async function seedCollection(page: Page, slugs: string[]) {
  const data = {
    version: 1,
    parks: Object.fromEntries(slugs.map((slug, i) => [slug, { collectedAt: new Date(Date.UTC(2026, 0, i + 1)).toISOString() }])),
  };
  await page.addInitScript(
    ([key, value]) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    },
    [STORAGE_KEY, JSON.stringify(data)],
  );
}

export const storedSlugs = (page: Page) =>
  page.evaluate((key) => Object.keys(JSON.parse(localStorage.getItem(key) ?? "{}").parks ?? {}), STORAGE_KEY);

/** Matches React hydration failures, including the minified production forms (#418, #419, #422, #423, #425). */
export const HYDRATION_RE = /hydrat|Minified React error #(418|419|422|423|425)|react\.dev\/errors\/(418|419|422|423|425)/i;

/** The display name of every account the tests create. */
export const NAME = "Rae Ranger";

/** A fresh email per test run, so reruns and parallel workers never share an account. */
export const uniqueEmail = () => `e2e-${test.info().workerIndex}-${Date.now()}@example.test`;

/** Signs in through the test-only route with the page's request context, so the session cookie lands in the browser. */
export async function signIn(page: Page, email: string) {
  const res = await page.request.post("/api/test/sign-in", { data: { email, name: NAME } });
  expect(res.status()).toBe(200);
}

/** Steps through a first park's celebration: the park, then the "First park" milestone. */
export async function closeFirstParkCelebration(page: Page, park: string) {
  await page.getByRole("dialog", { name: `${park} National Park` }).getByRole("button", { name: "Continue" }).click();
  await page.getByRole("dialog", { name: "First park" }).getByRole("button", { name: "Done" }).click();
}

/** Every patch keeps its shape, 100 wide to 120 tall, however it is scaled. */
export async function expectPatchShapes(page: Page) {
  const ratios = await page.getByRole("main").evaluate((main) =>
    [...main.querySelectorAll('[role="img"][aria-label$=" patch"]')].flatMap((el) => {
      const { width, height } = el.getBoundingClientRect();
      return height > 0 ? [width / height] : [];
    }),
  );
  expect(ratios.length).toBeGreaterThan(0);
  for (const ratio of ratios) expect(Math.abs(ratio / (100 / 120) - 1)).toBeLessThan(0.01);
}
