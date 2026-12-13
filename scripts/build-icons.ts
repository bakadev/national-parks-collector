/**
 * Renders the site icons from src/app/icon.svg (our badge):
 *   src/app/favicon.ico   16, 32 and 48px PNGs in one ICO, for browsers and link previews
 *   src/app/apple-icon.png 180px on the cream page colour, for iOS home screens and Messages
 * Run with `npm run gen:icons` after changing icon.svg.
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const svg = readFileSync("src/app/icon.svg");
const png = (size: number) => sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();

/** An ICO file whose entries are PNGs (supported by every current browser). */
export function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const dir = Buffer.alloc(16 * images.length);
  let offset = 6 + dir.length;
  images.forEach(({ size, data }, i) => {
    const at = i * 16;
    dir.writeUInt8(size >= 256 ? 0 : size, at);
    dir.writeUInt8(size >= 256 ? 0 : size, at + 1);
    dir.writeUInt8(0, at + 2);
    dir.writeUInt8(0, at + 3);
    dir.writeUInt16LE(1, at + 4);
    dir.writeUInt16LE(32, at + 6);
    dir.writeUInt32LE(data.length, at + 8);
    dir.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([header, dir, ...images.map((i) => i.data)]);
}

async function main() {
  const sizes = [16, 32, 48];
  const images = await Promise.all(sizes.map(async (size) => ({ size, data: await png(size) })));
  writeFileSync("src/app/favicon.ico", ico(images));
  const apple = await sharp(svg, { density: 384 })
    .resize(144, 144)
    .extend({ top: 18, bottom: 18, left: 18, right: 18, background: "#f5f2ec" })
    .flatten({ background: "#f5f2ec" })
    .png()
    .toBuffer();
  writeFileSync("src/app/apple-icon.png", apple);
  console.log("wrote src/app/favicon.ico and src/app/apple-icon.png");
}

if (process.argv[1]?.endsWith("build-icons.ts")) void main();
