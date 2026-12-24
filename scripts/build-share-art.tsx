/**
 * Builds the finished art the share pictures place (src/server/share-picture), as transparent PNGs
 * in generated/share-art/: every patch with its name, the milestone badges, a patch shadow and the
 * site mark. The picture library can't clip nested parts to the shield, so patches are cut out here.
 * Runs before dev, build and test (see package.json) and skips anything already up to date.
 */
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp, { type Sharp } from "sharp";
import { MILESTONES } from "@/data/milestones";
import { PARKS } from "@/data/parks";
import { badgeSrc, patchSrc } from "@/lib/art";
import { letterName } from "@/lib/patch-lettering";
import { PATCH_INNER, PATCH_OUTER, svgPoints } from "@/lib/patch-shape";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "generated/share-art");
mkdirSync(out, { recursive: true });

const W = 580;
const H = W * 1.2;
const SMALL = 280;
const BADGE = 420;

const inRoot = (p: string) => path.join(root, p);
const mtime = (p: string) => statSync(p).mtimeMs;
const RECIPE = Math.max(
  ...["scripts/build-share-art.tsx", "src/lib/patch-lettering.ts", "src/lib/patch-shape.ts", "src/data/parks.ts"].map((p) =>
    mtime(inRoot(p)),
  ),
);
const fresh = (source: string, ...targets: string[]) =>
  targets.every((t) => existsSync(t) && mtime(t) >= Math.max(mtime(source), RECIPE));

const fonts = [700, 600].flatMap((weight) =>
  ["latin", "latin-ext"].map((range) => ({
    name: range === "latin" ? "Oswald" : "Oswald Ext",
    weight: weight as 600 | 700,
    data: readFileSync(inRoot(`assets/fonts/oswald-${range}-${weight}-normal.woff`)),
  })),
);

const shield = (points: Parameters<typeof svgPoints>[0], width = W, height = H) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><polygon points="${svgPoints(points, width, height)}" fill="#fff"/></svg>`;

const png = (image: Sharp) => image.png({ palette: true, quality: 90, effort: 7 });

/** The name band, as src/components/patch.tsx draws it. */
async function nameBand(name: string): Promise<Buffer> {
  const s = W / 190;
  const { lines, fontSize, tracking, bandTop } = letterName(name, W);
  const image = new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", position: "relative" }}>
        <div
          style={{
            position: "absolute",
            top: bandTop,
            left: 0,
            right: 0,
            bottom: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            background: "rgba(24,32,30,0.9)",
            paddingTop: 6 * s,
            fontFamily: "Oswald, Oswald Ext",
          }}
        >
          {lines.map((line) => (
            <div
              key={line}
              style={{
                fontSize,
                fontWeight: 700,
                color: "#fff",
                letterSpacing: tracking * fontSize,
                marginRight: -tracking * fontSize,
                lineHeight: lines.length > 1 ? 1.08 : 1,
                whiteSpace: "nowrap",
              }}
            >
              {line}
            </div>
          ))}
          <div
            style={{
              marginTop: 3 * s,
              fontSize: 7 * s,
              fontWeight: 600,
              letterSpacing: 2.1 * s,
              marginRight: -2.1 * s,
              lineHeight: 1,
              color: "#f2b45c",
              whiteSpace: "nowrap",
            }}
          >
            · NATIONAL PARK ·
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts },
  );
  return Buffer.from(await image.arrayBuffer());
}

async function patch(slug: string, name: string): Promise<boolean> {
  const source = inRoot(`public${patchSrc(slug)}`);
  const large = path.join(out, `${slug}-${W}.png`);
  const small = path.join(out, `${slug}-${SMALL}.png`);
  if (fresh(source, large, small)) return false;
  const art = await sharp(source)
    .resize(W, H, { fit: "cover" })
    .composite([{ input: await nameBand(name) }])
    .png()
    .toBuffer();
  const cut = await sharp(art)
    .ensureAlpha()
    .composite([{ input: Buffer.from(shield(PATCH_INNER)), blend: "dest-in" }])
    .png()
    .toBuffer();
  const whole = await sharp(Buffer.from(shield(PATCH_OUTER))).composite([{ input: cut }]).png().toBuffer();
  await Promise.all([
    png(sharp(whole)).toFile(large),
    png(sharp(whole).resize(SMALL, SMALL * 1.2)).toFile(small),
  ]);
  return true;
}

/** Badge art in a circle inside the earned ring, as src/components/milestone-badge.tsx draws it. */
async function badge(id: (typeof MILESTONES)[number]["id"]): Promise<boolean> {
  const src = badgeSrc(id);
  if (!src) throw new Error(`No badge art for ${id}`);
  const source = inRoot(`public${src}`);
  const target = path.join(out, `badge-${id}.png`);
  if (fresh(source, target)) return false;
  const inner = Math.round(BADGE * 0.858);
  const zoomed = Math.round(inner * 1.14);
  const edge = Math.floor((zoomed - inner) / 2);
  const circle = `<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${inner}"><circle cx="${inner / 2}" cy="${inner / 2}" r="${inner / 2}"/></svg>`;
  const art = await sharp(await sharp(source).resize(zoomed, zoomed, { fit: "cover" }).toBuffer())
    .extract({ left: edge, top: edge, width: inner, height: inner })
    .ensureAlpha()
    .composite([{ input: Buffer.from(circle), blend: "dest-in" }])
    .png()
    .toBuffer();
  const stroke = BADGE * 0.027;
  const ring = `<svg xmlns="http://www.w3.org/2000/svg" width="${BADGE}" height="${BADGE}"><circle cx="${BADGE / 2}" cy="${BADGE / 2}" r="${(BADGE - stroke) / 2}" fill="#fff" stroke="#e0782f" stroke-width="${stroke}"/></svg>`;
  await png(sharp(Buffer.from(ring)).composite([{ input: art }])).toFile(target);
  return true;
}

/** One soft shadow for every patch: the shield, blurred, in a box 1.3 times the patch. */
async function shadow(): Promise<void> {
  const [w, h] = [260, 312];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><polygon transform="translate(30 36)" points="${svgPoints(PATCH_OUTER, 200, 240)}" fill="rgb(40,30,20)" fill-opacity="0.34"/></svg>`;
  await sharp(Buffer.from(svg)).blur(9).png().toFile(path.join(out, "shadow.png"));
}

async function main() {
  const jobs = [
    ...PARKS.map((p) => () => patch(p.slug, p.name)),
    ...MILESTONES.map((m) => () => badge(m.id)),
  ];
  let made = 0;
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) if (await job()) made++;
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (!fresh(inRoot("public/brand/mark.svg"), path.join(out, "shadow.png"), path.join(out, "mark.png"))) {
    await shadow();
    await sharp(inRoot("public/brand/mark.svg")).resize(160, 160).png().toFile(path.join(out, "mark.png"));
  }
  console.log(`share art: ${made} made, ${PARKS.length + MILESTONES.length - made} already up to date`);
}

void main();
