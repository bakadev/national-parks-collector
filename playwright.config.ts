import { defineConfig, devices } from "@playwright/test";

// The port is configurable because 3000 is often taken on a dev machine.
const PORT = Number(process.env.E2E_PORT ?? 3217);
const BASE_URL = `http://localhost:${PORT}`;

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
    trace: "retain-on-failure",
    // The app skips confetti under reduced motion, which keeps the canvas out of the way.
    reducedMotion: "reduce",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // Mirrors production: the standalone server, with public/ and .next/static copied beside it.
    command: `npm run build && node scripts/start-standalone.mjs`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: "pipe",
    // Empty on purpose: the e2e run must never call the NPS API.
    env: { NPS_API_KEY: "", PORT: String(PORT), HOSTNAME: "127.0.0.1" },
  },
});
