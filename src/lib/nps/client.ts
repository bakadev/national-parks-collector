import "server-only";
import type { NpsAlert, NpsParkDetails } from "@/lib/nps/types";

const BASE_URL = "https://developer.nps.gov/api/v1";
const TIMEOUT_MS = 8000;
const PARK_REVALIDATE_S = 86400;
const ALERTS_REVALIDATE_S = 3600;

type Options = { apiKey?: string; fetchImpl?: typeof fetch };
type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function parkCodeParam(code: string): string {
  return encodeURIComponent(code.toLowerCase());
}

function rows(v: unknown): Obj[] {
  return Array.isArray(v) ? v.filter(isObj) : [];
}

/** GET an NPS endpoint with a query string. Returns `data`, or null on any failure. */
async function npsData(
  endpoint: string,
  query: string,
  opts: Options,
  revalidate: number,
): Promise<unknown[] | null> {
  const apiKey = opts.apiKey ?? process.env.NPS_API_KEY ?? "";
  if (!apiKey) return null;

  const url = `${BASE_URL}/${endpoint}?${query}`;
  const fetchImpl = opts.fetchImpl ?? fetch;

  try {
    const res = await fetchImpl(url, {
      headers: { "X-Api-Key": apiKey, Accept: "application/json" },
      next: { revalidate },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    if (!isObj(body) || !Array.isArray(body.data)) return null;
    return body.data;
  } catch {
    return null;
  }
}

function mapPark(raw: Obj): NpsParkDetails {
  return {
    fullName: str(raw.fullName),
    description: str(raw.description),
    url: str(raw.url),
    images: rows(raw.images)
      .filter((i) => typeof i.url === "string" && i.url !== "")
      .map((i) => ({
        url: str(i.url),
        altText: str(i.altText),
        title: str(i.title),
        credit: str(i.credit),
      })),
    operatingHours: rows(raw.operatingHours).map((h) => ({
      name: str(h.name),
      description: str(h.description),
    })),
    entranceFees: rows(raw.entranceFees).map((f) => ({
      cost: str(f.cost),
      title: str(f.title),
      description: str(f.description),
    })),
    activities: rows(raw.activities)
      .map((a) => str(a.name))
      .filter((name) => name !== ""),
  };
}

function mapAlert(raw: Obj): NpsAlert {
  return {
    id: str(raw.id),
    title: str(raw.title),
    description: str(raw.description),
    category: str(raw.category),
    url: str(raw.url),
  };
}

/** Park details for an NPS park code (e.g. "yose"). Null if unavailable. */
export async function getParkDetails(
  code: string,
  opts: Options = {},
): Promise<NpsParkDetails | null> {
  const data = await npsData(
    "parks",
    `parkCode=${parkCodeParam(code)}`,
    opts,
    PARK_REVALIDATE_S,
  );
  const first = data ? rows(data)[0] : undefined;
  return first ? mapPark(first) : null;
}

/** Up to 20 current alerts for an NPS park code. Null if unavailable. */
export async function getParkAlerts(
  code: string,
  opts: Options = {},
): Promise<NpsAlert[] | null> {
  const data = await npsData(
    "alerts",
    `parkCode=${parkCodeParam(code)}&limit=20`,
    opts,
    ALERTS_REVALIDATE_S,
  );
  return data ? rows(data).map(mapAlert) : null;
}
