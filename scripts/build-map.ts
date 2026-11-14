// Projects U.S. state outlines and park coordinates into per-region SVG data and writes
// src/data/map.generated.json. Deterministic: same input gives byte-identical output.
// Run with `npm run gen:map` after editing park coordinates or pinOffset values.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import {
  geoAlbers,
  geoConicEqualArea,
  geoMercator,
  geoPath,
  type GeoPermissibleObjects,
  type GeoProjection,
} from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { PARKS } from "../src/data/parks";
import { badgePoint, parsePathRings, ringsBBox } from "../src/lib/geometry";
import { badgeClearance, badgeRadius } from "../src/lib/map-badge";
import { pinRegion, type MapRegionId } from "../src/lib/pin-region";

const require = createRequire(import.meta.url);
const topo = require("us-atlas/states-10m.json") as Topology;
const all = feature(topo, topo.objects.states as GeometryCollection) as FeatureCollection<Geometry>;
const byFips = new Map<string, Feature<Geometry>>(all.features.map((f) => [String(f.id), f]));

const PAD = 8;
const r1 = (n: number) => Math.round(n * 10) / 10;

const STATES_LOWER48 = [...byFips.keys()].filter(
  (id) => !["02", "15", "60", "66", "69", "72", "78"].includes(id),
);

// Alaska: drop polygons whose longitude crosses to the far western Aleutians (east of the antimeridian
// they wrap), so the state fills its box instead of shrinking.
function alaskaFeature(): Feature<Geometry> {
  const f = byFips.get("02")!;
  const g = f.geometry as GeoJSON.MultiPolygon;
  const keep = g.coordinates.filter((poly) => {
    const lons = poly[0].map((c) => c[0]);
    return Math.max(...lons) < 0 && Math.min(...lons) > -180;
  });
  return { ...f, geometry: { type: "MultiPolygon", coordinates: keep } };
}

type RegionDef = {
  viewBox: [number, number];
  fips: string[];
  features?: Feature<Geometry>[];
  projection: () => GeoProjection;
};

const REGIONS: Record<MapRegionId, RegionDef> = {
  lower48: { viewBox: [960, 600], fips: STATES_LOWER48, projection: () => geoAlbers() },
  ak: {
    viewBox: [300, 220],
    fips: ["02"],
    features: [alaskaFeature()],
    projection: () => geoConicEqualArea().rotate([154, 0]).parallels([55, 65]),
  },
  hi: { viewBox: [220, 150], fips: ["15"], projection: () => geoMercator() },
  as: { viewBox: [160, 110], fips: ["60"], projection: () => geoMercator() },
  vi: { viewBox: [160, 110], fips: ["78"], projection: () => geoMercator() },
};

for (const id of ["60", "78"]) {
  if (!byFips.has(id)) throw new Error(`us-atlas states-10m is missing FIPS ${id}`);
}

const projections = {} as Record<MapRegionId, GeoProjection>;
type StateOut = { fips: string; d: string; bbox?: number[]; badge?: number[] | null };
type PinOut = { region: MapRegionId; x: number; y: number; ax: number; ay: number };
const out = {
  regions: {} as Record<string, { viewBox: [number, number]; states: StateOut[] }>,
  pins: {} as Record<string, PinOut>,
};

for (const id of Object.keys(REGIONS) as MapRegionId[]) {
  const def = REGIONS[id];
  const feats = def.features ?? def.fips.map((f) => byFips.get(f)!);
  const fc: FeatureCollection<Geometry> = { type: "FeatureCollection", features: feats };
  const [w, h] = def.viewBox;
  const projection = def.projection();
  projection.fitExtent([[PAD, PAD], [w - PAD, h - PAD]], fc as GeoPermissibleObjects);
  projections[id] = projection;
  const path = geoPath(projection).digits(1);
  out.regions[id] = {
    viewBox: def.viewBox,
    states: feats.map((f) => ({ fips: String(f.id), d: path(f) ?? "" })),
  };
}

for (const park of PARKS) {
  const region = pinRegion(park);
  const pt = projections[region]([park.lng, park.lat]);
  if (!pt) throw new Error(`${park.slug} does not project in ${region}`);
  const ax = r1(pt[0]);
  const ay = r1(pt[1]);
  out.pins[park.slug] = {
    region,
    x: r1(ax + (park.pinOffset?.dx ?? 0)),
    y: r1(ay + (park.pinOffset?.dy ?? 0)),
    ax,
    ay,
  };
}

// Per state: its projected bounding box (the small-state rule and art cover-fit use it) and
// where its completion badge sits (wholly inside the shape, clear of every pin dot and leader
// anchor), or null where no spot fits it.
for (const id of Object.keys(REGIONS) as MapRegionId[]) {
  const avoid = Object.values(out.pins)
    .filter((p) => p.region === id)
    .flatMap((p) => [{ x: p.x, y: p.y }, { x: p.ax, y: p.ay }]);
  for (const state of out.regions[id].states) {
    const rings = parsePathRings(state.d);
    state.bbox = ringsBBox(rings);
    state.badge = badgePoint(rings, avoid, { clearance: badgeClearance(id), fit: badgeRadius(id) });
  }
}

const file = path.resolve(import.meta.dirname, "../src/data/map.generated.json");
const json = JSON.stringify(out) + "\n";
writeFileSync(file, json);
console.log(`map: ${Object.keys(out.pins).length} pins, ${(json.length / 1024).toFixed(0)} KB`);
