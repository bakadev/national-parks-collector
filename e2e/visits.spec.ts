import { expect, test, type Browser, type Page } from "@playwright/test";
import { signIn, uniqueEmail, waitForHydration } from "./helpers";

// Needs the webServer's E2E_AUTH=1 (playwright.config.ts). Google is never called.

const park = (page: Page) => page.getByRole("dialog", { name: "Zion", exact: true });
const patch = (page: Page) => page.getByRole("link", { name: /^Zion/ });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const zions = async (page: Page) => Object.keys((await (await page.request.get("/api/me/collection")).json()).parks);
const stored = async (page: Page) => (await (await page.request.get("/api/me/visits")).json()).visits.zion ?? [];

/** Signed in with Zion collected, on the Collection page once its visits are known. */
async function start(page: Page, email = uniqueEmail()) {
  await signIn(page, email);
  await page.request.put("/api/me/collection/zion", { data: {} });
  await open(page, "/collection");
  return email;
}
async function open(page: Page, path: string) {
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/me/visits") && r.request().method() === "GET");
  await page.goto(path);
  await waitForHydration(page);
  await loaded;
}
async function choose(page: Page, label: string, option: string) {
  const menu = page.getByRole("combobox", { name: label });
  await menu.click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(menu).toContainText(option);
}
const add = (page: Page, data: object) => page.request.post("/api/me/visits", { data: { park: "zion", ...data } });

test("add, edit and delete a visit", { tag: "@webkit" }, async ({ page }) => {
  await start(page);
  await patch(page).click();
  await expect(page).toHaveURL(/\/collection\?park=zion$/);
  await expect(park(page).getByText("No visits recorded")).toBeVisible();

  await button(page, "Add a visit").click();
  await choose(page, "Year", "2022");
  await choose(page, "Month", "October");
  await choose(page, "Day", "14");
  await page.getByLabel("Note (optional)").fill("Gold cottonwoods");
  await button(page, "Save visit").click();
  await expect(park(page).getByText("1 visit, in 2022")).toBeVisible();
  await expect(park(page).getByText("Gold cottonwoods")).toBeVisible();

  await button(page, "Edit October 14, 2022").click();
  await page.getByRole("radio", { name: "Year" }).click();
  await button(page, "Save visit").click();
  await expect(park(page).getByRole("heading", { name: "2022", exact: true })).toBeVisible();
  expect(await stored(page)).toMatchObject([{ year: 2022, month: null, day: null, note: "Gold cottonwoods" }]);

  // Back closes the window; the patch has the count, and the visit is there after a reload.
  await page.goBack();
  await expect(park(page)).toBeHidden();
  await expect(page).toHaveURL(/\/collection$/);
  await expect(patch(page)).toHaveAccessibleName(/1 visit$/);
  await open(page, "/collection?park=zion");
  await button(page, "Delete 2022").click();
  await button(page, "Delete visit").click();
  await expect(park(page).getByText("No visits recorded")).toBeVisible();
  await button(page, "Close").click();
  await expect(park(page)).toBeHidden();
  await expect(page).toHaveURL(/\/collection$/);
});

test("works from the keyboard alone", async ({ page, isMobile }) => {
  test.skip(isMobile, "a desktop keyboard");
  await start(page);
  await patch(page).focus();
  await page.keyboard.press("Enter");
  await expect(park(page)).toBeVisible();
  await button(page, "Add a visit").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "New visit" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Exact day" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Month" })).toBeChecked();
  await page.keyboard.press("Tab"); // Month: opens, takes typing, and Escape closes only the menu
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(park(page)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "December" })).toBeFocused();
  await page.keyboard.type("jan");
  await expect(page.getByRole("option", { name: "January" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "Month" })).toContainText("January");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(page.getByRole("combobox", { name: "Month" })).toBeFocused();
  await page.keyboard.press("Tab"); // Year
  await page.keyboard.press("Tab"); // Note
  await page.keyboard.type("Typed");
  // Escape asks, and Escape again keeps writing.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Discard this visit?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Note (optional)")).toHaveValue("Typed");
  await page.getByLabel("Note (optional)").focus();
  await page.keyboard.press("Tab"); // Cancel
  await page.keyboard.press("Tab"); // Save
  await page.keyboard.press("Enter");
  await expect(button(page, "Add a visit")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(park(page)).toBeHidden();
  await expect(patch(page)).toBeFocused();
});

test("removing a park with visits asks first, on its own page too", { tag: "@webkit" }, async ({ page }) => {
  await start(page);
  await add(page, { year: 2019 });
  await add(page, { year: 2022, note: "Gold" });
  await open(page, "/parks/zion");
  const collect = page.getByRole("button", { name: "✓ Collected Zion" });
  const ask = page.getByRole("dialog", { name: "Remove Zion?" });
  await collect.click();
  await expect(ask).toContainText("Your 2 visits and their notes will be deleted too. This can’t be undone.");
  await button(page, "Keep Zion").click();
  await expect(collect).toBeVisible();
  expect(await stored(page)).toHaveLength(2);

  await open(page, "/collection?park=zion");
  await button(page, "Remove from collection").click();
  await expect(park(page)).toBeHidden();
  const removed = page.waitForResponse((r) => r.request().method() === "DELETE" && r.status() === 204);
  await button(page, "Remove park").click();
  await removed;
  expect(await zions(page)).toEqual([]);
  await expect(patch(page)).toHaveAttribute("href", "/parks/zion");
});

test("a page that is out of date asks again with the right number", async ({ page, browser, baseURL }) => {
  const email = await start(page);
  await onAnotherDevice(browser, baseURL, async (other) => {
    await signIn(other, email);
    await add(other, { year: 2020, note: "From the other one" });
  });
  await page.getByRole("button", { name: "✓ Collected Zion" }).click();
  await expect(page.getByRole("dialog", { name: "Remove Zion?" })).toContainText("Your visit and its note will be deleted too.");
  expect(await stored(page)).toHaveLength(1);
  await button(page, "Remove park").click();
  await expect.poll(() => zions(page)).toEqual([]);
});

async function onAnotherDevice(browser: Browser, baseURL: string | undefined, run: (page: Page) => Promise<void>) {
  const context = await browser.newContext({ baseURL, reducedMotion: "reduce" });
  try {
    await run(await context.newPage());
  } finally {
    await context.close();
  }
}

test("a note typed when the connection drops is kept, and saves later", async ({ page, context }) => {
  await start(page);
  await patch(page).click();
  await button(page, "Add a visit").click();
  await page.getByLabel("Note (optional)").fill("Long story");
  await context.setOffline(true);
  await button(page, "Save visit").click();
  await expect(park(page).getByRole("alert")).toHaveText("Couldn’t save this visit. Try again.");
  await expect(page.getByLabel("Note (optional)")).toHaveValue("Long story");
  await context.setOffline(false);
  await button(page, "Save visit").click();
  await expect(park(page).getByText("Long story")).toBeVisible();
});

test("Back asks before losing a note", { tag: "@webkit" }, async ({ page }) => {
  await start(page);
  await patch(page).click();
  await button(page, "Add a visit").click();
  const note = page.getByLabel("Note (optional)");
  await note.fill("Long story");
  const ask = page.getByRole("dialog", { name: "Discard this visit?" });
  await page.goBack();
  await expect(ask).toBeVisible();
  await expect(page).toHaveURL(/\?park=zion$/);
  await button(page, "Keep writing").click();
  await expect(ask).toBeHidden();
  await expect(note).toHaveValue("Long story");
  await page.goBack();
  await button(page, "Discard").click();
  await expect(park(page)).toBeHidden();
  await expect(page).toHaveURL(/\/collection$/);
  expect(await stored(page)).toHaveLength(0);
});

test("a guest is invited to sign up", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem("parks-collector:v1", JSON.stringify({ version: 1, parks: { zion: { collectedAt: "2026-01-01T00:00:00.000Z" } } })),
  );
  await page.goto("/collection");
  await waitForHydration(page);
  await patch(page).click();
  await expect(page.getByRole("heading", { name: "Remember every trip" })).toBeVisible();
  await expect(button(page, "Continue with Google")).toBeVisible();
  await expect(button(page, "Add a visit")).toBeHidden();
});

test("nobody else can see a visit", async ({ page, browser, baseURL }) => {
  await start(page);
  await add(page, { year: 1987, month: 6, day: 5, note: "PRIVATE-NOTE-7Q" });
  await open(page, "/collection");
  await expect(patch(page)).toHaveAccessibleName(/1 visit$/);
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(kept).not.toMatch(/PRIVATE-NOTE-7Q|1987/);

  const { code } = await (await page.request.patch("/api/me/share", { data: { use: true } })).json();
  await onAnotherDevice(browser, baseURL, async (visitor) => {
    const bodies: Promise<string>[] = [];
    visitor.on("response", (r) => {
      if (/text|json|script/.test(r.headers()["content-type"] ?? "")) bodies.push(r.text().catch(() => ""));
    });
    await visitor.goto(`/c/${code}`);
    await waitForHydration(visitor);
    await expect(visitor.getByRole("link", { name: "Zion", exact: true }).first()).toBeVisible();
    const seen = (await Promise.all(bodies)).join("\n") + (await visitor.content());
    expect(seen).toContain("zion");
    expect(seen).not.toMatch(/PRIVATE-NOTE-7Q|1987/);
    expect(await visitor.locator("main").innerText()).not.toMatch(/\d visits?/);
  });
});

for (const from of ["/parks/zion", "/collection"]) {
  test(`Collection, after collecting on ${from}, opens that park to add a visit`, async ({ page }) => {
    await signIn(page, uniqueEmail());
    await page.goto(from);
    await waitForHydration(page);
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
    const saved = page.waitForResponse((r) => r.url().endsWith("/api/me/collection/zion") && r.request().method() === "PUT" && r.ok());
    await page.getByRole("button", { name: from === "/collection" ? /^Collect\s*Zion/ : /^Collect/ }).first().click();
    await saved;
    await page.getByRole("dialog", { name: "Zion National Park" }).getByRole("link", { name: "Collection" }).click();
    await expect(page).toHaveURL(/\/collection\?park=zion$/);
    const park = page.getByRole("dialog", { name: "Zion", exact: true });
    await expect(park.getByRole("button", { name: "Add a visit" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await park.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/collection$/);
  });
}
