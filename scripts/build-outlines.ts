// Fetches each park's boundary from the NPS API and writes a small SVG silhouette per park to
// src/data/park-outlines.generated.json. Deterministic for the same NPS data: slugs are sorted
// and coordinates rounded. Run with `npm run gen:outlines` (needs NPS_API_KEY in the
// environment or .env.local). Failures are logged and skipped; the page draws nothing for them.
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PARKS } from "../src/data/parks";
import { outlineShape } from "../src/lib/outline";

const BOX = 120;
const TOLERANCE = 0.6;
const TIMEOUT_MS = 90_000;
const OUT = path.join(process.cwd(), "src/data/park-outlines.generated.json");

/** Parks whose NPS boundary doesn't make a recognisable silhouette; the page draws no outline for them. */
const EXCLUDED: Record<string, string> = {
  "american-samoa": "npsa's units are so far apart that the islands draw as two distant specks",
  "wrangell-st-elias": "the NPS boundary data for wrst covers only a fragment of the park",
};

type Pt = [number, number];
type Geometry = { type: "Polygon"; coordinates: Pt[][] } | { type: "MultiPolygon"; coordinates: Pt[][][] };

if (!process.env.NPS_API_KEY && existsSync(".env.local")) process.loadEnvFile(".env.local");
const key = process.env.NPS_API_KEY;
if (!key) {
  console.error("NPS_API_KEY is not set (environment or .env.local).");
  process.exit(1);
}

function polygonsOf(geometry: Geometry | undefined): Pt[][][] {
  if (geometry?.type === "Polygon") return [geometry.coordinates];
  if (geometry?.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

async function fetchPolygons(code: string): Promise<Pt[][][]> {
  const res = await fetch(`https://developer.nps.gov/api/v1/mapdata/parkboundaries/${code}`, {
    headers: { "X-Api-Key": key!, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as { features?: { geometry?: Geometry }[]; geometry?: Geometry };
  const geometries = body.features ? body.features.map((f) => f.geometry) : [body.geometry];
  return geometries.flatMap(polygonsOf);
}

async function main() {
  const out: Record<string, { d: string; w: number; h: number }> = {};
  const skipped: string[] = [];
  for (const park of PARKS) {
    if (EXCLUDED[park.slug]) {
      skipped.push(park.slug);
      console.warn(`skip ${park.slug} (${park.npsParkCode}): excluded, ${EXCLUDED[park.slug]}`);
      continue;
    }
    const started = Date.now();
    try {
      const shape = outlineShape(await fetchPolygons(park.npsParkCode), BOX, TOLERANCE);
      if (!shape) throw new Error("no polygon");
      out[park.slug] = shape;
      console.log(`ok   ${park.slug} (${park.npsParkCode}) ${shape.d.length} chars, ${Date.now() - started} ms`);
    } catch (err) {
      skipped.push(park.slug);
      console.warn(`skip ${park.slug} (${park.npsParkCode}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const sorted = Object.fromEntries(Object.keys(out).sort().map((slug) => [slug, out[slug]]));
  const json = JSON.stringify(sorted) + "\n";
  writeFileSync(OUT, json);
  console.log(`wrote ${Object.keys(sorted).length} outlines, ${(json.length / 1024).toFixed(1)} KB`);
  if (skipped.length) console.log(`skipped: ${skipped.join(", ")}`);
}

main();
