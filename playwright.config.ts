import { defineConfig, devices } from "@playwright/test";

// The port is configurable because 3000 is often taken on a dev machine.
const PORT = Number(process.env.E2E_PORT ?? 3217);
// One host for both the server and the tests, so they cannot disagree about localhost vs 127.0.0.1.
const HOST = "127.0.0.1";
const BASE_URL = `http://${HOST}:${PORT}`;
// Better Auth allows 100 calls per 10s per client address, which one address for the whole run
// exceeds (late tests then never learn who is signed in). Each worker is its own client, as behind a proxy.
const CLIENT_IP = `10.0.${Math.floor(Number(process.env.TEST_WORKER_INDEX ?? 0) / 250)}.${(Number(process.env.TEST_WORKER_INDEX ?? 0) % 250) + 1}`;

// Headless Chrome refuses to copy without this; WebKit allows it on a click and does not know the names.
const CLIPBOARD = ["clipboard-read", "clipboard-write"];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    extraHTTPHeaders: { "x-forwarded-for": CLIENT_IP },
    trace: "retain-on-failure",
    // The app skips confetti under reduced motion, which keeps the canvas out of the way.
    reducedMotion: "reduce",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, permissions: CLIPBOARD },
    },
    { name: "mobile", use: { ...devices["Pixel 7"], permissions: CLIPBOARD } },
    // WebKit: the phone scenarios plus the state-fill check (see e2e/collect.spec.ts).
    { name: "Mobile Safari", use: { ...devices["iPhone 14"] }, grep: /@webkit/ },
  ],
  webServer: {
    // Mirrors production: the standalone server, with public/ and .next/static copied beside it.
    command: `npm run build && node scripts/start-standalone.mjs`,
    url: BASE_URL,
    // Locally this can reuse a server running a stale build; stop it or run `npm run build` to test fresh code.
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: "pipe",
    // Empty on purpose: the e2e run must never call the NPS API.
    env: {
      NPS_API_KEY: "",
      PORT: String(PORT),
      HOSTNAME: HOST,
      // Its own database, so e2e never touches dev data or the db test project's tables.
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://parks:parks@localhost:5434/parks_e2e",
      // Turns on POST /api/test/sign-in (e2e/account.spec.ts). Fixed test values: Google is never called.
      E2E_AUTH: "1",
      BETTER_AUTH_URL: BASE_URL,
      BETTER_AUTH_SECRET: "e2e-only-secret-not-used-anywhere-else-0123456789",
      GOOGLE_CLIENT_ID: "test",
      GOOGLE_CLIENT_SECRET: "test",
    },
  },
});
