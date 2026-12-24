import { ImageResponse } from "next/og";
import type { CSSProperties, ReactNode } from "react";
import sharp from "sharp";
import { MILESTONES } from "@/data/milestones";
import { PARKS } from "@/data/parks";
import { STATE_NAMES } from "@/data/states";
import { getPark } from "@/lib/parks";
import { shareTitle } from "@/lib/share";
import { CARD_SIZES, earnedFeature, type CardSize, type CardStyle, type Feature } from "@/lib/share-card";
import { completedStates } from "@/lib/states";
import { badgeArt, fonts, mapArt, MAP_H, MAP_W, markArt, patchArt, pinAt, shadowArt, stateArt } from "./art";

export type CardInput = {
  /** Collected first to last. */
  parks: readonly string[];
  /** False for a guest, whose link carries no order: their patches go A–Z. */
  ordered: boolean;
  name: string | null;
  feature: Feature;
  style: CardStyle;
  size: CardSize;
};

/** What our two font subsets can draw. Anything else would send the picture library to the network for a font. */
const DRAWABLE = /^[\u0020-\u007e\u00a0-\u00ac\u00ae-\u017f\u0218-\u021b\u02bb\u2013\u2014\u2018\u2019\u201c\u201d\u2026]+$/;

/** The name as the picture can draw it, or null to leave it off. */
export function drawableName(name: string | null): string | null {
  const composed = name?.normalize("NFC").trim();
  return composed && DRAWABLE.test(composed) ? composed : null;
}

/** The input reduced to what can change the picture. */
export function settle(input: CardInput): CardInput {
  return { ...input, name: drawableName(input.name), feature: earnedFeature(input.feature, input.parks) };
}

const INK = "#1d2b28";
const PAPER = "#f5f2ec";
const FOREST = "#1f4d3a";
const SUNSET = "#e0782f";
const BACKGROUND: Record<CardStyle, string> = { art: PAPER, map: "#dfeae7", green: FOREST };
const HEADING = "Oswald, Oswald Ext";
const BODY = "Inter, Inter Ext";

type Box = { left: number; top: number; width: number; height: number };

const PATCH_RATIO = 1.2;
/** Where the wall may go, per size, and how many columns it has for 3+, 7+ and 13+ patches. */
const WALL: Record<CardSize, Box & { columns: [number, number, number] }> = {
  card: { left: 528, top: 44, width: 644, height: 542, columns: [3, 4, 5] },
  square: { left: 60, top: 400, width: 960, height: 520, columns: [3, 4, 5] },
  tall: { left: 60, top: 470, width: 960, height: 1250, columns: [2, 3, 4] },
};
/** With 13 or more, the wall runs off the edges: the first patch's place and size. */
const FULL: Record<CardSize, { left: number; top: number; patch: number; gap: number; bottom: number }> = {
  card: { left: 512, top: -36, patch: 130, gap: 9, bottom: 630 },
  square: { left: 14, top: 408, patch: 200, gap: 13, bottom: 1080 },
  tall: { left: 14, top: 470, patch: 254, gap: 12, bottom: 1920 },
};

/** Where each patch goes, newest first. Every box is 100:120. */
export function wallLayout(count: number, size: CardSize): Box[] {
  const area = WALL[size];
  const [few, some, many] = area.columns;
  // The square picture is short: two even rows keep its patches large.
  const middle = size === "square" ? Math.ceil(count / 2) : some;
  const columns = count >= 13 ? many : count >= 7 ? middle : count >= 3 ? few : count;
  const boxes: Box[] = [];
  if (count >= 13) {
    const { left, top, patch, gap, bottom } = FULL[size];
    const rows = Math.ceil(count / columns);
    const height = patch * PATCH_RATIO;
    // Few enough rows to fit: centre them. Otherwise start above the edge and run off the bottom.
    const fits = rows * (height + gap) - gap <= area.height;
    const from = fits ? area.top + (area.height - (rows * (height + gap) - gap)) / 2 : top;
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / columns);
      const y = from + row * (height + gap);
      if (y >= bottom) break;
      const inRow = Math.min(columns, count - row * columns);
      const indent = ((columns - inRow) * (patch + gap)) / 2;
      boxes.push({ left: left + indent + (i % columns) * (patch + gap), top: y, width: patch, height });
    }
    return boxes;
  }
  const rows = Math.ceil(count / columns);
  const gap = size === "card" ? 18 : 24;
  const widest = size === "card" ? 330 : size === "square" ? 400 : 640;
  const width = Math.min(
    widest,
    (area.width - (columns - 1) * gap) / columns,
    (area.height - (rows - 1) * gap) / rows / PATCH_RATIO,
  );
  const height = width * PATCH_RATIO;
  const top = area.top + (area.height - (rows * (height + gap) - gap)) / 2;
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, count - row * columns);
    const rowWidth = inRow * (width + gap) - gap;
    boxes.push({
      left: area.left + (area.width - rowWidth) / 2 + (i % columns) * (width + gap),
      top: top + row * (height + gap),
      width,
      height,
    });
  }
  return boxes;
}

const at = (box: Box): CSSProperties => ({ position: "absolute", ...box });

// eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a picture, not a page
const Img = ({ src, box }: { src: string; box: Box }) => <img src={src} width={box.width} height={box.height} style={at(box)} />;

function Patch({ src, shadow, box }: { src: string; shadow: string; box: Box }) {
  const { width, height } = box;
  return (
    <div style={{ ...at(box), display: "flex" }}>
      <Img src={shadow} box={{ left: -width * 0.15, top: -height * 0.15 + width * 0.03, width: width * 1.3, height: height * 1.3 }} />
      <Img src={src} box={{ left: 0, top: 0, width, height }} />
    </div>
  );
}

type Words = { title: string; lines: string[] };

/** The picture's own words. The card's title and description are in cardWords (src/lib/share-card.ts). */
function pictureWords({ feature, name, parks }: CardInput): Words {
  const count = `${parks.length} of ${PARKS.length} parks`;
  const by = name ? ` by ${name}` : "";
  const whose = name ? `${count} · ${shareTitle(name)}` : count;
  if (feature.kind === "park") {
    return { title: getPark(feature.slug)!.name, lines: [`National park collected${by}`, count] };
  }
  if (feature.kind === "badge") {
    const { name: title, rule, howTo } = MILESTONES.find((m) => m.id === feature.id)!;
    const n = rule.kind === "count" ? rule.n : 0;
    const what =
      n === 1
        ? "The first national park collected"
        : n === PARKS.length
          ? "Every national park collected"
          : n > 0
            ? `${n} national parks collected`
            : howTo.replace(/^Collect a/, "A").replace(/\.$/, "").replace(/'/g, "’");
    return { title, lines: [what, whose] };
  }
  if (feature.kind === "state") {
    const n = PARKS.filter((p) => p.states.includes(feature.code)).length;
    return {
      title: `${STATE_NAMES[feature.code]} complete`,
      lines: [
        n === 1 ? "Its only national park, collected" : `${n === 2 ? "Both" : `All ${n}`} national parks collected`,
        whose,
      ],
    };
  }
  const states = completedStates(new Set(parks)).length;
  const done = states === 0 ? "" : ` · ${states} ${states === 1 ? "state" : "states"} complete`;
  return { title: shareTitle(name ?? ""), lines: [`${count}${done}`] };
}

/** The text column's place and type size. */
const TEXT: Record<CardSize, { left: number; top: number; width: number; title: number; line: number; bar: number }> = {
  card: { left: 60, top: 60, width: 420, title: 78, line: 31, bar: 20 },
  square: { left: 76, top: 72, width: 928, title: 112, line: 42, bar: 26 },
  tall: { left: 76, top: 96, width: 928, title: 116, line: 44, bar: 26 },
};
const MAP_TEXT = { width: 350, title: 66, line: 28 };

/** The footer's band at the bottom, which text must stay above. */
const FOOTER: Record<CardSize, number> = { card: 110, square: 134, tall: 134 };

/** Rough width of a letter, in em: a little generous, so text never takes more room than planned. */
const EM = {
  heading: (c: string) => (/[A-Z0-9mw]/.test(c) ? 0.6 : 0.48),
  body: (c: string) => (/[A-Zmw]/.test(c) ? 0.74 : 0.55),
};

/** How many lines `text` takes in `width`, breaking at spaces and after hyphens. Infinity when a word can't fit. */
function lineCount(text: string, fontSize: number, width: number, em: (c: string) => number): number {
  let lines = 1;
  let used = 0;
  for (const word of text.split(/(?<=[ -])/)) {
    const w = [...word.trimEnd()].reduce((sum, c) => sum + em(c), 0) * fontSize;
    if (w > width) return Infinity;
    if (used + w > width) {
      lines++;
      used = 0;
    }
    used += w + (word.endsWith(" ") ? 0.28 * fontSize : 0);
  }
  return lines;
}

/** The largest type, down from the usual sizes, that keeps the title on `most` lines and everything within `height`. */
function fitText(words: Words, t: { width: number; title: number; line: number; bar: number }, height: number, most: number) {
  let { title, line } = t;
  const fits = () => {
    const titleLines = lineCount(words.title, title, t.width, EM.heading);
    const lines = words.lines.reduce((sum, l) => sum + lineCount(l, line, t.width, EM.body), 0);
    const total = titleLines * title * 1.08 + lines * line * 1.3 + words.lines.length * line * 0.5 + t.bar + line * 0.8;
    return titleLines <= most && total <= height;
  };
  while (title > t.title * 0.4 && !fits()) {
    title *= 0.96;
    line = Math.max(line * 0.99, t.line * 0.78);
  }
  return { title, line };
}

function Text({ words, input, bar }: { words: Words; input: CardInput; bar: boolean }) {
  const { size, style, parks } = input;
  const t = { ...TEXT[size], ...(size === "card" && style === "map" ? MAP_TEXT : {}) };
  const room = size === "card" ? CARD_SIZES.card.height - FOOTER.card - t.top : size === "square" ? 340 : 380;
  const { title, line: lineSize } = fitText(words, t, room, size === "card" ? 3 : 2);
  const line = (text: string) => (
    <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: lineSize, lineHeight: 1.3, marginTop: lineSize * 0.5, wordBreak: "break-word" }}>
      {text}
    </div>
  );
  const track = style === "green" ? "rgba(245,242,236,0.22)" : "rgba(29,43,40,0.14)";
  return (
    <div style={{ position: "absolute", left: t.left, top: t.top, width: t.width, display: "flex", flexDirection: "column" }}>
      <div style={{ fontFamily: HEADING, fontWeight: 600, fontSize: title, lineHeight: 1.08, wordBreak: "break-word" }}>{words.title}</div>
      {line(words.lines[0])}
      {bar && (
        <div style={{ display: "flex", height: t.bar, marginTop: lineSize * 0.8, borderRadius: t.bar, background: track, overflow: "hidden" }}>
          <div
            style={{ width: Math.max(t.bar, (parks.length / PARKS.length) * t.width), height: t.bar, borderRadius: t.bar, background: SUNSET }}
          />
        </div>
      )}
      {words.lines[1] && line(words.lines[1])}
    </div>
  );
}

/** Logo and address. On a full wall it sits on a strip, so patches can run behind it. */
function Footer({ mark, size, strip }: { mark: string; size: CardSize; strip: boolean }) {
  const { width, height } = CARD_SIZES[size];
  const small = size === "card";
  const icon = small ? 52 : 74;
  const band = FOOTER[size];
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: height - band,
        width: small ? 520 : width,
        height: band,
        paddingLeft: TEXT[size].left - 6,
        display: "flex",
        alignItems: "center",
        background: strip && !small ? PAPER : "transparent",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a picture, not a page */}
      <img src={mark} width={icon} height={icon} />
      <div style={{ fontFamily: HEADING, fontWeight: 600, fontSize: small ? 26 : 38, letterSpacing: small ? 1 : 1.5, marginLeft: small ? 12 : 18 }}>
        nationalparkscollector.com
      </div>
    </div>
  );
}

/** The featured park, badge or state's art in a box `width` wide. */
async function featureArt(input: CardInput, width: number, place: (height: number) => { left: number; top: number }): Promise<ReactNode> {
  const { feature } = input;
  if (feature.kind === "park") {
    const box = { ...place(width * PATCH_RATIO), width, height: width * PATCH_RATIO };
    return <Patch src={await patchArt(feature.slug, width)} shadow={await shadowArt()} box={box} />;
  }
  const box = { ...place(width), width, height: width };
  if (feature.kind === "badge") return <Img src={await badgeArt(feature.id)} box={box} />;
  if (feature.kind === "state") return <Img src={await stateArt(feature.code, input.parks, Math.round(width))} box={box} />;
  return null;
}

/** The map's place per size, with and without art beside it. */
const MAP_BOX: Record<CardSize, { plain: Box; beside: Box; art: number }> = {
  card: { plain: mapBox(424, 66, 764), beside: mapBox(424, 66, 764), art: 252 },
  square: { plain: mapBox(40, 340, 1000), beside: mapBox(40, 430, 800), art: 300 },
  tall: { plain: mapBox(24, 740, 1032), beside: mapBox(24, 480, 1032), art: 480 },
};
function mapBox(left: number, top: number, width: number): Box {
  return { left, top, width, height: (width * MAP_H) / MAP_W };
}

async function body(input: CardInput): Promise<ReactNode> {
  const { feature, parks, size, style, ordered } = input;
  const { width: W, height: H } = CARD_SIZES[size];
  const all = feature.kind === "all";

  if (style === "map") {
    const { plain, beside, art } = MAP_BOX[size];
    const box = all ? plain : beside;
    const map = <Img src={await mapArt(parks, feature.kind === "park" ? feature.slug : null, box.width)} box={box} />;
    if (all) return map;
    const width = feature.kind === "park" ? art : art * 1.08;
    const hero = await featureArt(input, width, (height) => {
      if (size === "tall") return { left: (W - width) / 2, top: 1150 + (620 - height) / 2 };
      const low = { left: W - width - (size === "card" ? 40 : 52), top: H - height - (size === "card" ? 28 : 40) };
      // The featured park's own dot must stay in sight.
      const pin = feature.kind === "park" ? pinAt(feature.slug) : null;
      const x = pin && box.left + (pin.x * box.width) / MAP_W;
      const y = pin && box.top + (pin.y * box.height) / MAP_H;
      const hidden = x !== null && y !== null && x > low.left - 24 && y > low.top - 24;
      return hidden ? { left: low.left, top: size === "card" ? 28 : box.top - 24 } : low;
    });
    return [map, hero];
  }

  if (!all) {
    const width = { card: 400, square: 400, tall: 760 }[size] * (feature.kind === "park" ? 1 : 1.12);
    return featureArt(input, width, (height) =>
      size === "card"
        ? { left: 846 - width / 2, top: (H - height) / 2 }
        : { left: (W - width) / 2, top: { square: 692, tall: 1130 }[size] - height / 2 },
    );
  }

  if (style === "green") {
    const digits = String(parks.length).length;
    const fontSize = { card: 380, square: 500, tall: 640 }[size];
    const caption = { card: 64, square: 88, tall: 104 }[size];
    const box = { card: { left: 540, top: 90, width: 620, height: 450 }, square: { left: 76, top: 360, width: 928, height: 580 }, tall: { left: 76, top: 640, width: 928, height: 1000 } }[size];
    return (
      <div
        style={{
          ...at(box),
          display: "flex",
          flexDirection: size === "tall" ? "column" : "row",
          alignItems: size === "tall" ? "flex-start" : "center",
          justifyContent: size === "card" ? "center" : "flex-start",
          fontFamily: HEADING,
        }}
      >
        <div style={{ fontWeight: 700, fontSize: digits === 1 ? fontSize * 1.05 : fontSize, lineHeight: 1, letterSpacing: -fontSize * 0.02 }}>
          {String(parks.length)}
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontWeight: 600,
            fontSize: caption,
            lineHeight: 1.12,
            marginLeft: size === "tall" ? 0 : 28,
            marginTop: size === "tall" ? 24 : fontSize * 0.38,
          }}
        >
          <div>{`of ${PARKS.length}`}</div>
          <div>parks</div>
        </div>
      </div>
    );
  }

  const shown = ordered ? [...parks].reverse() : [...parks].sort();
  const boxes = wallLayout(shown.length, size);
  const shadow = await shadowArt();
  const art = await Promise.all(boxes.map((b, i) => patchArt(shown[i], b.width)));
  return boxes.map((box, i) => <Patch key={shown[i]} src={art[i]} shadow={shadow} box={box} />);
}

/** Draws a picture as a JPEG. */
export async function drawCard(raw: CardInput): Promise<Buffer> {
  const input = settle(raw);
  const { size, style, feature, parks } = input;
  const all = feature.kind === "all";
  const [drawn, mark, files] = await Promise.all([body(input), markArt(), fonts()]);
  const image = new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          display: "flex",
          width: "100%",
          height: "100%",
          background: BACKGROUND[style],
          color: style === "green" ? PAPER : INK,
        }}
      >
        {drawn}
        <Text words={pictureWords(input)} input={input} bar={!(all && style === "green")} />
        <Footer mark={mark} size={size} strip={all && style === "art" && parks.length >= 13} />
      </div>
    ),
    { ...CARD_SIZES[size], fonts: files },
  );
  return sharp(Buffer.from(await image.arrayBuffer())).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
}
