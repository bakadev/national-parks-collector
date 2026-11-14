import { afterEach, describe, expect, it, vi } from "vitest";
import { getParkAlerts, getParkDetails } from "@/lib/nps/client";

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
    },
    { altText: "no url", title: "Dropped", credit: "NPS" },
  ],
  operatingHours: [{ name: "Main", description: "Open all day" }],
  entranceFees: [{ cost: "35.00", title: "Vehicle", description: "7 days" }],
  activities: [{ id: "1", name: "Hiking" }, { id: "2", name: "Camping" }],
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
        },
      ],
      operatingHours: [{ name: "Main", description: "Open all day" }],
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
