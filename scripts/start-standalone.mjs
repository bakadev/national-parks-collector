// Starts the production standalone server the way the Dockerfile lays it out:
// public/, drizzle/ and .next/static are copied beside .next/standalone/server.js. Used by `npm start` and the e2e run.
// Listens on PORT (default 3000) and HOSTNAME (default 0.0.0.0), both read from the environment.
// Run `npm run build` first.
import { cpSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const standalone = join(root, ".next", "standalone");
const server = join(standalone, "server.js");

if (!existsSync(server)) {
  console.error("Missing .next/standalone/server.js. Run `npm run build` first.");
  process.exit(1);
}

cpSync(join(root, "public"), join(standalone, "public"), { recursive: true });
cpSync(join(root, "drizzle"), join(standalone, "drizzle"), { recursive: true });
cpSync(join(root, ".next", "static"), join(standalone, ".next", "static"), { recursive: true });

// server.js chdirs into its own folder and listens on PORT/HOSTNAME from the environment.
await import(server);
