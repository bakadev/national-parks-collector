import { describe, expect, it } from "vitest";
import type { CelebrationStep } from "@/components/celebration/celebration-context";
import { sheetToShow } from "./nudge-rules";

const park: CelebrationStep = { kind: "park", slug: "zion", collectedAt: "2026-01-01T00:00:00.000Z", count: 1 };
const first: CelebrationStep = { kind: "milestone", id: "first" };
const ten: CelebrationStep = { kind: "milestone", id: "ten" };

describe("sheetToShow", () => {
  it("shows the park after the first celebration", () => {
    expect(sheetToShow(0, [park, first])).toEqual({ slug: "zion" });
  });

  it("skips a second celebration that only has the First park milestone", () => {
    expect(sheetToShow(1, [park, first])).toBeNull();
  });

  it("skips a second celebration with no milestone", () => {
    expect(sheetToShow(1, [park])).toBeNull();
  });

  it("shows the session's park for a later milestone", () => {
    expect(sheetToShow(1, [{ ...park, slug: "acadia" }, ten])).toEqual({ slug: "acadia" });
  });

  it("never shows a third time", () => {
    expect(sheetToShow(2, [park, ten])).toBeNull();
    expect(sheetToShow(5, [park])).toBeNull();
  });

  it("needs a park step the first time", () => {
    expect(sheetToShow(0, [first])).toBeNull();
    expect(sheetToShow(0, [])).toBeNull();
  });

  it("needs a park step the second time too", () => {
    expect(sheetToShow(1, [ten])).toBeNull();
  });
});
