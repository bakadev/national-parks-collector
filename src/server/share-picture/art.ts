import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { MilestoneId } from "@/data/milestones";
import { PATCH_ASPECT, patchSrc } from "@/lib/art";
import { MAP, type MapRegionId, type MapState } from "@/lib/map";
import { orderedCollection } from "@/lib/share";
import { artFocus, artPlacement, stateCodeForFips, stateFills } from "@/lib/state-fills";
import { completedStates } from "@/lib/states";

// The server is small: hold no decoded pictures between draws.
sharp.cache(false);

const root = /* turbopackIgnore: true */ process.cwd();
const uri = (type: string, data: Buffer) => `data:image/${type};base64,${data.toString("base64")}`;

/** Finished art from scripts/build-share-art.tsx, as a data address. Small pieces are kept; they are reused by every wall. */
const kept = new Map<string, Promise<string>>();
function built(file: string): Promise<string> {
  const load = () => readFile(path.join(root, "generated/share-art", file)).then((data) => uri("png", data));
  if (file.endsWith("-580.png")) return load();
  let art = kept.get(file);
  if (!art) {
    art = load();
    art.catch(() => kept.delete(file));
    kept.set(file, art);
  }
  return art;
}

export const patchArt = (slug: string, width: number) => built(`${slug}-${width > 200 ? 580 : 280}.png`);
export const badgeArt = (id: MilestoneId) => built(`badge-${id}.png`);
export const markArt = () => built("mark.png");
export const shadowArt = () => built("shadow.png");

let fontFiles: Promise<{ name: string; weight: 500 | 600 | 700; data: Buffer }[]> | undefined;
export function fonts() {
  fontFiles ??= Promise.all(
    (
      [
        ["Oswald", "oswald", 600],
        ["Oswald", "oswald", 700],
        ["Inter", "inter", 500],
      ] as const
    ).flatMap(([name, file, weight]) =>
      (["latin", "latin-ext"] as const).map(async (range) => ({
        name: range === "latin" ? name : `${name} Ext`,
        weight,
        data: await readFile(path.join(root, "assets/fonts", `${file}-${range}-${weight}-normal.woff`)),
      })),
    ),
  );
  fontFiles.catch(() => (fontFiles = undefined));
  return fontFiles;
}

const COLOR = {
  land: "#f1e8d4",
  border: "#c9b892",
  done: "#a9c89d",
  inset: "#e6efec",
  insetBorder: "#b9c9c4",
  pin: "#e0782f",
  edge: "#8c7a52",
};

const STAR = "M0,-3.7 L1.09,-1.5 L3.52,-1.14 L1.76,0.57 L2.18,2.99 L0,1.85 L-2.18,2.99 L-1.76,0.57 L-3.52,-1.14 L-1.09,-1.5Z";

const svgPng = async (svg: string, width: number) =>
  uri("png", await sharp(Buffer.from(svg), { unlimited: true }).resize({ width }).png().toBuffer());

/** The whole map: the lower 48 with the other regions as tiles where the ocean is, in lower-48 units. */
export const MAP_W = 960;
export const MAP_H = 616;
const TILES: Record<Exclude<MapRegionId, "lower48">, { x: number; y: number; width: number }> = {
  ak: { x: 0, y: 468, width: 172 },
  hi: { x: 182, y: 524, width: 110 },
  as: { x: 862, y: 428, width: 98 },
  vi: { x: 862, y: 526, width: 98 },
};
const TILE_PAD = 8;

/** Where a region's drawing sits on the whole map. */
function placement(region: MapRegionId) {
  if (region === "lower48") return { x: 0, y: 0, scale: 1 };
  const tile = TILES[region];
  return { x: tile.x + TILE_PAD, y: tile.y + TILE_PAD, scale: (tile.width - 2 * TILE_PAD) / MAP.regions[region].viewBox[0] };
}

/** A park's dot, in lower-48 units on the whole map. */
export function pinAt(slug: string): { x: number; y: number } | null {
  const pin = MAP.pins[slug];
  if (!pin) return null;
  const at = placement(pin.region);
  return { x: at.x + pin.x * at.scale, y: at.y + pin.y * at.scale };
}

/** The map with complete states in green and a dot for every park, the featured one larger. */
export async function mapArt(parks: readonly string[], featured: string | null, width: number): Promise<string> {
  const done = new Set(completedStates(new Set(parks)));
  const parts = (Object.keys(MAP.regions) as MapRegionId[]).map((region) => {
    const { x, y, scale } = placement(region);
    const [vw, vh] = MAP.regions[region].viewBox;
    const tile =
      region === "lower48"
        ? ""
        : `<rect x="${x - TILE_PAD}" y="${y - TILE_PAD}" width="${vw * scale + 2 * TILE_PAD}" height="${vh * scale + 2 * TILE_PAD}" rx="8" fill="${COLOR.inset}" stroke="${COLOR.insetBorder}"/>`;
    const land = MAP.regions[region].states
      .map(
        (s) =>
          `<path d="${s.d}" fill="${done.has(stateCodeForFips(s.fips) ?? "") ? COLOR.done : COLOR.land}" stroke="${COLOR.border}" stroke-width="${1 / scale}"/>`,
      )
      .join("");
    return `${tile}<g transform="translate(${x} ${y}) scale(${scale})">${land}</g>`;
  });
  const dots = [...parks]
    .sort((a, b) => Number(a === featured) - Number(b === featured))
    .map((slug) => {
      const at = pinAt(slug);
      const big = slug === featured;
      return at
        ? `<circle cx="${at.x}" cy="${at.y}" r="${big ? 15 : 8.5}" fill="${COLOR.pin}" stroke="#fff" stroke-width="${big ? 5 : 2.5}"/>`
        : "";
    });
  return svgPng(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${(width * MAP_H) / MAP_W}" viewBox="0 0 ${MAP_W} ${MAP_H}">${parts.join("")}${dots.join("")}</svg>`,
    Math.round(width),
  );
}

function findState(code: string): MapState | undefined {
  return Object.values(MAP.regions)
    .flatMap((r) => r.states)
    .find((s) => stateCodeForFips(s.fips) === code);
}

/** A complete state cut from the same park art the site's map gives it, or map green with a star. Square. */
export async function stateArt(code: string, parks: readonly string[], size: number): Promise<string> {
  const state = findState(code);
  if (!state) throw new Error(`No outline for ${code}`);
  const [bx, by, bw, bh] = state.bbox;
  const side = Math.max(bw, bh) * 1.06;
  const view = `${bx - (side - bw) / 2} ${by - (side - bh) / 2} ${side} ${side}`;
  const fill = stateFills(orderedCollection(parks))[code];
  let inside: string;
  if (fill?.kind === "art") {
    const box = artPlacement(state.bbox, artFocus(fill.slug, code), PATCH_ASPECT);
    const art = await sharp(path.join(root, "public", patchSrc(fill.slug))).jpeg({ quality: 88 }).toBuffer();
    inside = `<clipPath id="s"><path d="${state.d}"/></clipPath><image href="${uri("jpeg", art)}" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#s)"/>`;
  } else {
    const [cx, cy] = state.badge ?? [bx + bw / 2, by + bh / 2];
    const star = side / 26;
    inside = `<path d="${state.d}" fill="${COLOR.done}"/><g transform="translate(${cx} ${cy}) scale(${star})"><circle r="6" fill="#1f4d3a"/><path d="${STAR}" fill="${COLOR.land}"/></g>`;
  }
  return svgPng(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${view}">${inside}<path d="${state.d}" fill="none" stroke="#fff" stroke-width="${side * 0.026}" stroke-linejoin="round"/><path d="${state.d}" fill="none" stroke="${COLOR.edge}" stroke-width="${side * 0.008}" stroke-linejoin="round"/></svg>`,
    size,
  );
}
