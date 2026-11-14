import type { Page } from "@playwright/test";

export const STORAGE_KEY = "parks-collector:v1";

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
