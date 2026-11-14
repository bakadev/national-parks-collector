import "server-only";
import { cleanNpsText } from "@/lib/nps/text";
import type { NpsAlert, NpsParkDetails } from "@/lib/nps/types";

const BASE_URL = "https://developer.nps.gov/api/v1";
/** NPS can be slow (a 200 after 35s has been measured), so give it room. Keep next.config.ts staticPageGenerationTimeout (240s) well above this. Nobody waits on this at request time. */
export const NPS_TIMEOUT_MS = 90_000;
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

/** A displayed string: NPS "plain text" can still carry tags and entities. */
function text(v: unknown): string {
  return cleanNpsText(str(v));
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
  code: string,
  query: string,
  opts: Options,
  revalidate: number,
): Promise<unknown[] | null> {
  const apiKey = opts.apiKey ?? process.env.NPS_API_KEY ?? "";
  if (!apiKey) return null;

  const url = `${BASE_URL}/${endpoint}?${query}`;
  const fetchImpl = opts.fetchImpl ?? fetch;

  const started = Date.now();
  // Opt-in (NPS_DEBUG=1): endpoint, park code, outcome and timing only. Never the key, headers or URL.
  const log = (outcome: string) => {
    if (process.env.NPS_DEBUG === "1") {
      console.log(`[nps] ${endpoint} ${code.toLowerCase()} ${outcome} ${Date.now() - started}ms`);
    }
  };

  try {
    const res = await fetchImpl(url, {
      headers: { "X-Api-Key": apiKey, Accept: "application/json" },
      next: { revalidate },
      signal: AbortSignal.timeout(NPS_TIMEOUT_MS),
    });
    if (!res.ok) {
      log(String(res.status));
      return null;
    }
    const body: unknown = await res.json();
    if (!isObj(body) || !Array.isArray(body.data)) {
      log(`${res.status} bad-body`);
      return null;
    }
    log(String(res.status));
    return body.data;
  } catch (err) {
    log(err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError") ? "timeout" : "error");
    return null;
  }
}

function mapPark(raw: Obj): NpsParkDetails {
  return {
    fullName: text(raw.fullName),
    description: text(raw.description),
    url: str(raw.url),
    images: rows(raw.images)
      .filter((i) => typeof i.url === "string" && i.url !== "")
      .map((i) => ({
        url: str(i.url),
        altText: text(i.altText),
        title: text(i.title),
        credit: text(i.credit),
      })),
    operatingHours: rows(raw.operatingHours).map((h) => ({
      name: text(h.name),
      description: text(h.description),
    })),
    entranceFees: rows(raw.entranceFees).map((f) => ({
      cost: text(f.cost),
      title: text(f.title),
      description: text(f.description),
    })),
    activities: rows(raw.activities)
      .map((a) => text(a.name))
      .filter((name) => name !== ""),
  };
}

function mapAlert(raw: Obj): NpsAlert {
  return {
    id: str(raw.id),
    title: text(raw.title),
    description: text(raw.description),
    category: text(raw.category),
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
    code,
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
    code,
    `parkCode=${parkCodeParam(code)}&limit=20`,
    opts,
    ALERTS_REVALIDATE_S,
  );
  return data ? rows(data).map(mapAlert) : null;
}
