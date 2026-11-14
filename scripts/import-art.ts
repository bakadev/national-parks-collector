// One-off import of the approved generated art into public/ (output is committed).
// Run with `npm run import:art`, then `npx tsx scripts/build-art-index.ts`.
// Art files never contain text: the app draws the patch frame and lettering.
import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import sharp, { type ResizeOptions } from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const src = (p: string) => path.join(root, "design", p);
const dest = (p: string) => {
  const abs = path.join(root, p);
  mkdirSync(path.dirname(abs), { recursive: true });
  return abs;
};

const MILESTONE_IDS = ["first", "ten", "q", "f", "all", "m5", "ak", "b48"];

async function webp(from: string, to: string, resize: ResizeOptions, quality: number) {
  await sharp(src(from)).resize(resize).webp({ quality }).toFile(dest(to));
  console.log(`${from} → ${to}`);
}

async function main() {
  for (const slug of ["zion", "glacier", "everglades"]) {
    await webp(`generated/test-1/nbp-${slug}.png`, `public/patches/${slug}.webp`, { height: 720 }, 80);
  }
  await webp("generated/support-1/placeholder.png", "public/patches/placeholder.webp", { height: 720 }, 80);

  for (const id of MILESTONE_IDS) {
    await webp(`generated/support-1/badge-${id}.png`, `public/badges/${id}.webp`, { width: 420, height: 420 }, 82);
  }

  await webp("generated/support-1/home-header.png", "public/art/home-header.webp", { width: 2000 }, 80);
  await webp("generated/support-1/map-texture.png", "public/art/map-texture.webp", { width: 1400 }, 70);

  for (const to of ["public/brand/mark.svg", "src/app/icon.svg"]) {
    copyFileSync(src("generated/support-1/mark.svg"), dest(to));
    console.log(`generated/support-1/mark.svg → ${to}`);
  }
  copyFileSync(src("patches/placeholder.svg"), dest("public/patches/placeholder.svg"));
  console.log("patches/placeholder.svg → public/patches/placeholder.svg");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
