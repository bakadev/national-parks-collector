import { afterEach, describe, expect, it, vi } from "vitest";
import { NPS_TIMEOUT_MS, getParkAlerts, getParkDetails, getParkVideos } from "@/lib/nps/client";

vi.mock("server-only", () => ({}));

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function fakeFetch(response: Response | Error) {
  return vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response.clone();
  });
}

const PARK = {
  fullName: "Sequoia and Kings Canyon National Parks",
  description: "Giant sequoias.",
  url: "https://www.nps.gov/seki/index.htm",
  images: [
    {
      url: "https://www.nps.gov/img/1.jpg",
      altText: "Trees",
      title: "Grove",
      credit: "NPS",
      caption: "Half Dome at dusk.",
    },
    { altText: "no url", title: "Dropped", credit: "NPS" },
  ],
  weatherInfo: "Summers are hot.",
  entrancePasses: [{ cost: "70.00", title: "Annual Entrance - Park", description: "12 months" }],
  operatingHours: [{ name: "Main", description: "Open all day" }],
  entranceFees: [{ cost: "35.00", title: "Vehicle", description: "7 days" }],
  activities: [{ id: "1", name: "Hiking" }, { id: "2", name: "Camping" }],
};

const ALL_DAY = {
  monday: "All Day", tuesday: "All Day", wednesday: "All Day", thursday: "All Day",
  friday: "All Day", saturday: "All Day", sunday: "All Day",
};
const CLOSED = {
  monday: "Closed", tuesday: "Closed", wednesday: "Closed", thursday: "Closed",
  friday: "Closed", saturday: "Closed", sunday: "Closed",
};

const ALERT = {
  id: "abc",
  title: "Road closed",
  description: "Road closed for snow.",
  category: "Park Closure",
  url: "https://www.nps.gov/seki/alerts.htm",
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("getParkDetails", () => {
  it("returns null without fetching when there is no key", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ data: [PARK] }));
    const result = await getParkDetails("seki", { apiKey: "", fetchImpl });
    expect(result).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns null without fetching when NPS_API_KEY is unset", async () => {
    const saved = process.env.NPS_API_KEY;
    delete process.env.NPS_API_KEY;
    try {
      const fetchImpl = fakeFetch(jsonResponse({ data: [PARK] }));
      const result = await getParkDetails("seki", { fetchImpl });
      expect(result).toBeNull();
      expect(fetchImpl).not.toHaveBeenCalled();
    } finally {
      if (saved !== undefined) process.env.NPS_API_KEY = saved;
    }
  });

  it("falls back to NPS_API_KEY from the environment", async () => {
    vi.stubEnv("NPS_API_KEY", "env-key");
    const fetchImpl = fakeFetch(jsonResponse({ data: [PARK] }));
    await getParkDetails("seki", { fetchImpl });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).get("X-Api-Key")).toBe("env-key");
  });

  it("maps a park and sends the key only in the header", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ data: [PARK] }));
    const result = await getParkDetails("seki", {
      apiKey: "test-key",
      fetchImpl,
    });

    expect(result).toEqual({
      fullName: "Sequoia and Kings Canyon National Parks",
      description: "Giant sequoias.",
      url: "https://www.nps.gov/seki/index.htm",
      images: [
        {
          url: "https://www.nps.gov/img/1.jpg",
          altText: "Trees",
          title: "Grove",
          credit: "NPS",
          caption: "Half Dome at dusk.",
        },
      ],
      weatherInfo: "Summers are hot.",
      entrancePasses: [{ cost: "70.00", title: "Annual Entrance - Park", description: "12 months" }],
      contacts: { phones: [], emails: [] },
      addresses: [],
      operatingHours: [{ name: "Main", description: "Open all day", standardHours: null, exceptions: [] }],
      entranceFees: [
        { cost: "35.00", title: "Vehicle", description: "7 days" },
      ],
      activities: ["Hiking", "Camping"],
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit & { next?: { revalidate?: number } },
    ];
    expect(url).toContain("parkCode=seki");
    expect(url).toContain("https://developer.nps.gov/api/v1/parks");
    expect(url).not.toContain("test-key");
    expect(new Headers(init.headers).get("X-Api-Key")).toBe("test-key");
    expect(init.next?.revalidate).toBe(86400);
    expect(init.signal).toBeDefined();
  });

  it("lower-cases and encodes the park code", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ data: [PARK] }));
    await getParkDetails("SEKI", { apiKey: "test-key", fetchImpl });
    const [url] = fetchImpl.mock.calls[0] as unknown as [string];
    expect(url).toContain("parkCode=seki");
  });

  it("returns null when data is empty", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ data: [] }));
    expect(
      await getParkDetails("seki", { apiKey: "test-key", fetchImpl }),
    ).toBeNull();
  });

  it("returns null on a non-2xx response", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ error: "boom" }, 500));
    expect(
      await getParkDetails("seki", { apiKey: "test-key", fetchImpl }),
    ).toBeNull();
  });

  it("returns null when fetch rejects (abort or network error)", async () => {
    const fetchImpl = fakeFetch(new DOMException("aborted", "AbortError"));
    expect(
      await getParkDetails("seki", { apiKey: "test-key", fetchImpl }),
    ).toBeNull();
  });

  it("returns null when the body is not JSON", async () => {
    const fetchImpl = fakeFetch(
      new Response("<html>oops</html>", { status: 200 }),
    );
    expect(
      await getParkDetails("seki", { apiKey: "test-key", fetchImpl }),
    ).toBeNull();
  });

  it("returns null when the JSON has no data array", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ total: 1 }));
    expect(
      await getParkDetails("seki", { apiKey: "test-key", fetchImpl }),
    ).toBeNull();
  });

  it("defaults a park with no images key to an empty array", async () => {
    const noImages: Partial<typeof PARK> = { ...PARK };
    delete noImages.images;
    const fetchImpl = fakeFetch(jsonResponse({ data: [noImages] }));
    const result = await getParkDetails("seki", {
      apiKey: "test-key",
      fetchImpl,
    });
    expect(result!.images).toEqual([]);
  });
});

describe("getParkDetails richer fields", () => {
  async function mapped(extra: Record<string, unknown>) {
    const fetchImpl = fakeFetch(jsonResponse({ data: [{ ...PARK, ...extra }] }));
    return (await getParkDetails("seki", { apiKey: "k", fetchImpl }))!;
  }

  it("maps weatherInfo, captions and passes", async () => {
    const r = await mapped({ weatherInfo: "<b>Mild</b> &amp; dry." });
    expect(r.weatherInfo).toBe("Mild & dry.");
    expect(r.images[0].caption).toBe("Half Dome at dusk.");
    expect(r.entrancePasses).toEqual([{ cost: "70.00", title: "Annual Entrance - Park", description: "12 months" }]);
  });

  it("maps standard hours and exceptions", async () => {
    const r = await mapped({
      operatingHours: [
        {
          name: "Main",
          description: "d",
          standardHours: ALL_DAY,
          exceptions: [{ name: "Winter", startDate: "2027-01-01", endDate: "2027-03-01", exceptionHours: CLOSED }],
        },
        { name: "Other", description: "no hours" },
        { name: "Partial", description: "p", standardHours: { monday: "Closed" } },
      ],
    });
    expect(r.operatingHours[0].standardHours).toEqual(ALL_DAY);
    expect(r.operatingHours[0].exceptions).toEqual([
      { name: "Winter", startDate: "2027-01-01", endDate: "2027-03-01", hours: CLOSED },
    ]);
    expect(r.operatingHours[1].standardHours).toBeNull();
    expect(r.operatingHours[1].exceptions).toEqual([]);
    expect(r.operatingHours[2].standardHours).toBeNull();
  });

  it("maps contacts and addresses", async () => {
    const r = await mapped({
      contacts: {
        phoneNumbers: [
          { type: "Voice", phoneNumber: "(209) 372-0200", extension: "" },
          { type: "Fax", phoneNumber: "", extension: "" },
        ],
        emailAddresses: [{ emailAddress: "a@nps.gov" }, { emailAddress: "" }],
      },
      addresses: [
        { type: "Physical", line1: "1 Main", line2: "", line3: "", city: "Yosemite", stateCode: "CA", postalCode: "95389" },
      ],
    });
    expect(r.contacts.phones).toEqual([{ type: "Voice", number: "(209) 372-0200", extension: "" }]);
    expect(r.contacts.emails).toEqual(["a@nps.gov"]);
    expect(r.addresses).toEqual([
      { type: "Physical", line1: "1 Main", line2: "", line3: "", city: "Yosemite", stateCode: "CA", postalCode: "95389" },
    ]);
  });

  it("tolerates missing new fields", async () => {
    const bare: Record<string, unknown> = { ...PARK };
    delete bare.weatherInfo;
    delete bare.entrancePasses;
    const fetchImpl = fakeFetch(jsonResponse({ data: [bare] }));
    const r = (await getParkDetails("seki", { apiKey: "k", fetchImpl }))!;
    expect(r.weatherInfo).toBe("");
    expect(r.entrancePasses).toEqual([]);
    expect(r.contacts).toEqual({ phones: [], emails: [] });
    expect(r.addresses).toEqual([]);
  });
});

describe("getParkAlerts", () => {
  it("returns null without fetching when there is no key", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ data: [ALERT] }));
    expect(await getParkAlerts("seki", { apiKey: "", fetchImpl })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps alerts and requests the parkCode with limit and cache", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ data: [ALERT] }));
    const result = await getParkAlerts("seki", {
      apiKey: "test-key",
      fetchImpl,
    });
    expect(result).toEqual([ALERT]);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit & { next?: { revalidate?: number } },
    ];
    expect(url).toContain("/alerts?parkCode=seki&limit=20");
    expect(url).not.toContain("test-key");
    expect(new Headers(init.headers).get("X-Api-Key")).toBe("test-key");
    expect(init.next?.revalidate).toBe(3600);
  });

  it("returns an empty array when data is empty", async () => {
    const fetchImpl = fakeFetch(jsonResponse({ data: [] }));
    expect(
      await getParkAlerts("seki", { apiKey: "test-key", fetchImpl }),
    ).toEqual([]);
  });

  it("returns null when fetch rejects", async () => {
    const fetchImpl = fakeFetch(new TypeError("network down"));
    expect(
      await getParkAlerts("seki", { apiKey: "test-key", fetchImpl }),
    ).toBeNull();
  });
});

function video(n: number, over: Record<string, unknown> = {}) {
  return {
    id: `v${n}`,
    permalinkUrl: `https://www.nps.gov/media/video/view.htm?id=v${n}`,
    title: `Video ${n}`,
    description: "A film.",
    credit: "NPS",
    durationMs: 538000,
    splashImage: { url: "https://www.nps.gov/img/poster.jpg" },
    captionFiles: [{ language: "english", fileType: "text/vtt", url: "https://www.nps.gov/cc/x.vtt" }],
    versions: [
      { fileType: "video/mp4", heightPixels: 1080, url: `https://www.nps.gov/v/${n}_1920x1080.mp4` },
      { fileType: "video/mp4", heightPixels: 720, url: `https://www.nps.gov/v/${n}_1280x720.mp4` },
    ],
    ...over,
  };
}

describe("getParkVideos", () => {
  const opts = (data: unknown[]) => ({ apiKey: "k", fetchImpl: fakeFetch(jsonResponse({ data })) });

  it("picks the 720p mp4 and keeps 4", async () => {
    const o = opts([1, 2, 3, 4, 5, 6].map((n) => video(n)));
    const r = await getParkVideos("yose", o);
    expect(r).toHaveLength(4);
    expect(r?.[0].src).toBe("https://www.nps.gov/v/1_1280x720.mp4");
    expect(r?.[0]).toMatchObject({
      id: "v1", title: "Video 1", durationMs: 538000,
      poster: "https://www.nps.gov/img/poster.jpg",
      captionsVtt: "https://www.nps.gov/cc/x.vtt",
      permalink: "https://www.nps.gov/media/video/view.htm?id=v1",
    });
    const [url, init] = o.fetchImpl.mock.calls[0] as unknown as [string, RequestInit & { next?: { revalidate?: number } }];
    expect(url).toContain("/multimedia/videos?parkCode=yose&limit=12");
    expect(init.next?.revalidate).toBe(86400);
  });

  it("falls back to the largest mp4 when there is no 720p", async () => {
    const v = video(1, {
      versions: [
        { fileType: "video/mp4", heightPixels: 360, url: "https://www.nps.gov/v/s.mp4" },
        { fileType: "video/mp4", heightPixels: 1080, url: "https://www.nps.gov/v/l.mp4" },
        { fileType: "video/webm", heightPixels: 2160, url: "https://www.nps.gov/v/x.webm" },
      ],
    });
    expect((await getParkVideos("yose", opts([v])))?.[0].src).toBe("https://www.nps.gov/v/l.mp4");
  });

  it("drops videos without a usable nps mp4", async () => {
    const bad = (url: string) => video(9, { versions: [{ fileType: "video/mp4", heightPixels: 720, url }] });
    const r = await getParkVideos("yose", opts([
      bad("https://evil.example.com/a.mp4"),
      bad("https://www.nps.govhttps://www.nps.gov/v/a.mp4"),
      video(1, { versions: [] }),
      video(2, { versions: [{ fileType: "video/webm", heightPixels: 720, url: "https://www.nps.gov/v/a.webm" }] }),
      video(3),
    ]));
    expect(r?.map((v) => v.id)).toEqual(["v3"]);
  });

  it("poster and captions only from nps hosts", async () => {
    const r = await getParkVideos("yose", opts([
      video(1, {
        splashImage: { url: "https://evil.example.com/p.jpg" },
        captionFiles: [
          { language: "spanish", fileType: "text/vtt", url: "https://www.nps.gov/cc/es.vtt" },
          { language: "english", fileType: "text/vtt", url: "https://evil.example.com/en.vtt" },
          { language: "english", fileType: "text/plain", url: "https://www.nps.gov/cc/en.txt" },
        ],
        permalinkUrl: "http://evil.example.com/x",
      }),
      video(2, { splashImage: { url: "" }, captionFiles: [] }),
    ]));
    expect(r?.[0]).toMatchObject({ poster: null, captionsVtt: null, permalink: "" });
    expect(r?.[1]).toMatchObject({ poster: null, captionsVtt: null });
  });

  it("returns null without a key / on 500", async () => {
    const f = fakeFetch(jsonResponse({ data: [video(1)] }));
    expect(await getParkVideos("yose", { apiKey: "", fetchImpl: f })).toBeNull();
    expect(f).not.toHaveBeenCalled();
    expect(await getParkVideos("yose", { apiKey: "k", fetchImpl: fakeFetch(jsonResponse({}, 500)) })).toBeNull();
  });
});

describe("timeout", () => {
  it("allows NPS 90 seconds to answer", async () => {
    const spy = vi.spyOn(AbortSignal, "timeout");
    await getParkDetails("seki", { apiKey: "k", fetchImpl: fakeFetch(jsonResponse({ data: [PARK] })) });
    expect(NPS_TIMEOUT_MS).toBe(90_000);
    expect(spy).toHaveBeenCalledWith(90_000);
  });
});

describe("NPS_DEBUG logging", () => {
  it("logs nothing by default", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await getParkDetails("seki", { apiKey: "secret-key", fetchImpl: fakeFetch(jsonResponse({ data: [PARK] })) });
    expect(log).not.toHaveBeenCalled();
  });

  it("logs one line per call with endpoint, park code, status and time, and never the key", async () => {
    vi.stubEnv("NPS_DEBUG", "1");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await getParkDetails("SEKI", { apiKey: "secret-key", fetchImpl: fakeFetch(jsonResponse({ data: [PARK] })) });
    await getParkAlerts("seki", { apiKey: "secret-key", fetchImpl: fakeFetch(jsonResponse({}, 503)) });
    expect(log).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[0][0]).toMatch(/^\[nps\] parks seki 200 \d+ms$/);
    expect(log.mock.calls[1][0]).toMatch(/^\[nps\] alerts seki 503 \d+ms$/);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-key");
  });

  it("logs timeout and error outcomes", async () => {
    vi.stubEnv("NPS_DEBUG", "1");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const timeout = Object.assign(new Error("t"), { name: "TimeoutError" });
    await getParkDetails("seki", { apiKey: "k", fetchImpl: fakeFetch(timeout) });
    await getParkDetails("seki", { apiKey: "k", fetchImpl: fakeFetch(new Error("boom")) });
    expect(log.mock.calls[0][0]).toMatch(/ timeout \d+ms$/);
    expect(log.mock.calls[1][0]).toMatch(/ error \d+ms$/);
  });
});

describe("text normalisation", () => {
  it("strips tags and decodes entities in displayed fields, not in URLs", async () => {
    const dirty = {
      ...PARK,
      fullName: "Sequoia &amp; Kings Canyon",
      description: "Giant <b>trees</b>.",
      activities: [{ id: "1", name: "Rock &amp; Roll" }],
    };
    const d = await getParkDetails("seki", { apiKey: "k", fetchImpl: fakeFetch(jsonResponse({ data: [dirty] })) });
    expect(d?.fullName).toBe("Sequoia & Kings Canyon");
    expect(d?.description).toBe("Giant trees.");
    expect(d?.activities).toEqual(["Rock & Roll"]);
    const a = await getParkAlerts("seki", {
      apiKey: "k",
      fetchImpl: fakeFetch(jsonResponse({ data: [{ ...ALERT, title: "<i>Closed</i> &lt;now&gt;" }] })),
    });
    expect(a?.[0].title).toBe("Closed <now>");
  });
});
