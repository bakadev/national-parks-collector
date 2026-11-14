import { describe, expect, it } from "vitest";
import { PARKS } from "@/data/parks";
import { STATE_NAMES } from "@/data/states";
import { getPark, parkFullName, parksByRegion, statesWithParks } from "@/lib/parks";

describe("park manifest", () => {
  it("has 63 parks with unique slugs", () => {
    expect(PARKS.length).toBe(63);
    expect(new Set(PARKS.map((p) => p.slug)).size).toBe(63);
  });

  it("gives Sequoia and Kings Canyon the shared seki code", () => {
    expect(getPark("sequoia")!.npsParkCode).toBe("seki");
    expect(getPark("kings-canyon")!.npsParkCode).toBe("seki");
  });

  it("has sane values for every park", () => {
    for (const p of PARKS) {
      expect(p.lat, p.slug).toBeGreaterThanOrEqual(-15);
      expect(p.lat, p.slug).toBeLessThanOrEqual(72);
      expect(p.lng, p.slug).toBeGreaterThanOrEqual(-171);
      expect(p.lng, p.slug).toBeLessThanOrEqual(-64);
      expect(p.established, p.slug).toBeGreaterThanOrEqual(1872);
      expect(p.established, p.slug).toBeLessThanOrEqual(2026);
      expect(p.acres, p.slug).toBeGreaterThan(0);
      for (const s of p.states) expect(STATE_NAMES, p.slug).toHaveProperty(s);
    }
  });

  it("has the expected region counts", () => {
    const counts = Object.fromEntries(
      parksByRegion().map((g) => [g.region.id, g.parks.length]),
    );
    expect(counts).toEqual({
      alaska: 8,
      pacific: 14,
      southwest: 12,
      rockies: 7,
      midwest: 9,
      southeast: 6,
      northeast: 3,
      islands: 4,
    });
  });

  it("covers 32 states and territories", () => {
    const states = statesWithParks();
    expect(states.length).toBe(32);
    expect(states).toContain("ID");
    expect(states).toContain("AS");
    expect(states).toContain("VI");
  });
});

describe("parkFullName", () => {
  it("adds National Park, except for American Samoa's official name", () => {
    expect(parkFullName(getPark("zion")!)).toBe("Zion National Park");
    expect(parkFullName(getPark("american-samoa")!)).toBe("National Park of American Samoa");
  });
});
