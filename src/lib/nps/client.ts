import "server-only";
import { cleanNpsText } from "@/lib/nps/text";
import { isNpsLink, isNpsUrl } from "@/lib/nps/urls";
import type { NpsAlert, NpsContacts, NpsHours, NpsParkDetails, NpsVideo, NpsWeekHours } from "@/lib/nps/types";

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

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;

/** A week of hours, or null unless all seven days are strings. */
function week(v: unknown): NpsWeekHours | null {
  if (!isObj(v) || !DAYS.every((d) => typeof v[d] === "string")) return null;
  return Object.fromEntries(DAYS.map((d) => [d, text(v[d])])) as NpsWeekHours;
}

function mapHours(h: Obj): NpsHours {
  return {
    name: text(h.name),
    description: text(h.description),
    standardHours: week(h.standardHours),
    exceptions: rows(h.exceptions).map((e) => ({
      name: text(e.name),
      startDate: str(e.startDate),
      endDate: str(e.endDate),
      hours: week(e.exceptionHours),
    })),
  };
}

function mapContacts(v: unknown): NpsContacts {
  const c = isObj(v) ? v : {};
  return {
    phones: rows(c.phoneNumbers)
      .map((p) => ({ type: text(p.type), number: text(p.phoneNumber), extension: text(p.extension) }))
      .filter((p) => p.number !== ""),
    emails: rows(c.emailAddresses)
      .map((e) => text(e.emailAddress))
      .filter((e) => e !== ""),
  };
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
        caption: text(i.caption),
      })),
    weatherInfo: text(raw.weatherInfo),
    entrancePasses: rows(raw.entrancePasses).map((f) => ({
      cost: text(f.cost),
      title: text(f.title),
      description: text(f.description),
    })),
    contacts: mapContacts(raw.contacts),
    addresses: rows(raw.addresses).map((a) => ({
      type: text(a.type),
      line1: text(a.line1),
      line2: text(a.line2),
      line3: text(a.line3),
      city: text(a.city),
      stateCode: text(a.stateCode),
      postalCode: text(a.postalCode),
    })),
    operatingHours: rows(raw.operatingHours).map(mapHours),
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

const MAX_VIDEOS = 4;

function mapVideo(raw: Obj): NpsVideo | null {
  const mp4s = rows(raw.versions).filter((v) => str(v.fileType) === "video/mp4" && isNpsUrl(str(v.url)));
  const height = (v: Obj) => (typeof v.heightPixels === "number" ? v.heightPixels : 0);
  const best = mp4s.find((v) => height(v) === 720) ?? mp4s.reduce<Obj | undefined>((a, v) => (!a || height(v) > height(a) ? v : a), undefined);
  if (!best) return null;

  const splash = isObj(raw.splashImage) ? str(raw.splashImage.url) : "";
  const caption = rows(raw.captionFiles).find(
    (c) => str(c.fileType) === "text/vtt" && /^en/i.test(str(c.language)) && isNpsUrl(str(c.url)),
  );
  const permalink = str(raw.permalinkUrl);
  return {
    id: str(raw.id),
    title: text(raw.title),
    description: text(raw.description),
    credit: text(raw.credit),
    durationMs: typeof raw.durationMs === "number" ? raw.durationMs : 0,
    src: str(best.url),
    poster: isNpsUrl(splash) ? splash : null,
    captionsVtt: caption ? str(caption.url) : null,
    permalink: isNpsLink(permalink) ? permalink : "",
  };
}

/** Up to 4 playable videos for an NPS park code. Null if unavailable. */
export async function getParkVideos(code: string, opts: Options = {}): Promise<NpsVideo[] | null> {
  const data = await npsData(
    "multimedia/videos",
    code,
    `parkCode=${parkCodeParam(code)}&limit=12`,
    opts,
    PARK_REVALIDATE_S,
  );
  if (!data) return null;
  return rows(data)
    .map(mapVideo)
    .filter((v): v is NpsVideo => v !== null)
    .slice(0, MAX_VIDEOS);
}
