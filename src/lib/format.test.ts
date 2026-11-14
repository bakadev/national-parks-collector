import { describe, expect, it } from "vitest";
import { formatCollectedDate } from "./format";

describe("formatCollectedDate", () => {
  it("formats as a short US date", () => {
    expect(formatCollectedDate("2026-11-14T12:00:00Z")).toBe("Nov 14, 2026");
  });
});
