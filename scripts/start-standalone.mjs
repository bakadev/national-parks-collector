// Starts the production standalone server the way the Dockerfile lays it out:
// public/ and .next/static are copied beside .next/standalone/server.js. Used by the e2e run.
import { cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const standalone = join(root, ".next", "standalone");

cpSync(join(root, "public"), join(standalone, "public"), { recursive: true });
cpSync(join(root, ".next", "static"), join(standalone, ".next", "static"), { recursive: true });

// server.js chdirs into its own folder and listens on PORT/HOSTNAME from the environment.
await import(join(standalone, "server.js"));
