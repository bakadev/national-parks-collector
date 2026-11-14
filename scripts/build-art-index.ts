// Scans public/patches and public/badges and writes src/data/art-index.generated.json.
// Runs before dev, build and test (see package.json). The output is committed (sorted, so
// it is stable) so a fresh clone can lint, typecheck and test; the hooks refresh it when art changes.
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildArtIndex } from "../src/lib/art-index";

const root = path.resolve(import.meta.dirname, "..");
const list = (dir: string) => {
  const abs = path.join(root, "public", dir);
  return existsSync(abs) ? readdirSync(abs) : [];
};

const index = buildArtIndex(list("patches"), list("badges"));
const out = path.join(root, "src/data/art-index.generated.json");
writeFileSync(out, JSON.stringify(index, null, 2) + "\n");
console.log(
  `art index: ${Object.keys(index.patches).length} patches, ${Object.keys(index.badges).length} badges`,
);
