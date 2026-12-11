import path from "node:path";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

const alias = { "@": path.resolve(import.meta.dirname, "src") };
const fileEnv = loadEnv("test", process.cwd(), "");
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? fileEnv.TEST_DATABASE_URL ?? "";
// globalSetup runs in this process and does not see test.env below.
if (testDatabaseUrl) process.env.TEST_DATABASE_URL = testDatabaseUrl;

export default defineConfig({
  plugins: [react()],
  resolve: { alias },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "jsdom",
          setupFiles: ["./vitest.setup.ts"],
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["e2e/**", "node_modules/**", "src/**/*.db.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          environment: "node",
          include: ["src/**/*.db.test.ts"],
          fileParallelism: false,
          globalSetup: ["./src/test/db-global-setup.ts"],
          env: {
            TEST_DATABASE_URL: testDatabaseUrl,
            DATABASE_URL: testDatabaseUrl,
            E2E_AUTH: "1",
            BETTER_AUTH_SECRET: "test-secret-at-least-32-characters-long",
            BETTER_AUTH_URL: "http://localhost:3217",
            GOOGLE_CLIENT_ID: "test",
            GOOGLE_CLIENT_SECRET: "test",
          },
        },
      },
    ],
  },
});
