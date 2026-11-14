import { describe, expect, it } from "vitest";
import { completedStates, newlyCompletedStates } from "@/lib/states";

const MOCK14 = [
  "acadia",
  "shenandoah",
  "great-smoky-mountains",
  "rocky-mountain",
  "death-valley",
  "joshua-tree",
  "kings-canyon",
  "sequoia",
  "yosemite",
  "grand-canyon",
  "canyonlands",
  "arches",
  "bryce-canyon",
  "zion",
];

describe("state completion", () => {
  it("completes states whose parks are all collected", () => {
    expect(completedStates(new Set(MOCK14)).sort()).toEqual([
      "ME",
      "NC",
      "TN",
      "VA",
    ]);
  });

  it("reports newly completed states", () => {
    const before = new Set(MOCK14);
    const after = new Set([...MOCK14, "capitol-reef"]);
    expect(newlyCompletedStates(before, after)).toEqual(["UT"]);
  });

  it("reports nothing when un-collecting", () => {
    const before = new Set(MOCK14);
    const after = new Set([...MOCK14, "capitol-reef"]);
    expect(newlyCompletedStates(after, before)).toEqual([]);
  });

  it("does not complete MT or WY from Yellowstone alone, but completes ID", () => {
    const done = completedStates(new Set(["yellowstone"]));
    expect(done).toContain("ID");
    expect(done).not.toContain("MT");
    expect(done).not.toContain("WY");
  });
});
