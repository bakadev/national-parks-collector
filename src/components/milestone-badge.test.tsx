import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { MilestoneBadge } from "@/components/milestone-badge";
import { MILESTONES, type MilestoneId, type MilestoneProgress } from "@/lib/milestones";

const get = (id: MilestoneId) => MILESTONES.find((m) => m.id === id)!;

function progress(got: number, of: number): MilestoneProgress {
  const unlocked = got >= of;
  return { got, of, unlocked, remaining: [], unlockedAt: unlocked ? "2026-01-01T00:00:00.000Z" : null };
}

describe("MilestoneBadge", () => {
  afterEach(cleanup);

  test("ring dash covers got/of of the circumference", () => {
    const { container } = render(
      <MilestoneBadge milestone={get("m5")} progress={progress(4, 5)} size={112} />,
    );
    const ring = container.querySelector("circle[stroke-dasharray]")!;
    const r = Number(ring.getAttribute("r"));
    const circumference = 2 * Math.PI * r;
    const dash = Number(ring.getAttribute("stroke-dasharray")!.split(/[ ,]+/)[0]);
    expect(Math.abs(dash - 0.8 * circumference)).toBeLessThanOrEqual(1);
  });

  test("count milestones show a number chip", () => {
    render(<MilestoneBadge milestone={get("ten")} progress={progress(3, 10)} size={112} />);
    expect(screen.getByText("10")).toBeInTheDocument();
  });

  test("locked badges are grayscale", () => {
    const { container } = render(
      <MilestoneBadge milestone={get("ten")} progress={progress(3, 10)} size={112} />,
    );
    expect(container.querySelector('[style*="grayscale"]')).not.toBeNull();
  });

  test("unlocked badges are not grayscale", () => {
    const { container } = render(
      <MilestoneBadge milestone={get("ten")} progress={progress(10, 10)} size={112} />,
    );
    expect(container.querySelector('[style*="grayscale"]')).toBeNull();
  });
});
