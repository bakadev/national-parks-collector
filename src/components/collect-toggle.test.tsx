import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CelebrationProvider } from "@/components/celebration/celebration-context";
import { CollectToggle } from "@/components/collect-toggle";
import { CollectionProvider } from "@/lib/collection/context";
import { LocalStorageStore } from "@/lib/collection/local-storage-store";

vi.mock("canvas-confetti", () => {
  const fire = Object.assign(vi.fn(), { reset: vi.fn() });
  const confetti = Object.assign(vi.fn(), { create: vi.fn(() => fire) });
  return { default: confetti };
});

function setup(props: Partial<Parameters<typeof CollectToggle>[0]> = {}) {
  render(
    <CollectionProvider store={new LocalStorageStore(null)}>
      <CelebrationProvider>
        <CollectToggle slug="zion" name="Zion" {...props} />
      </CelebrationProvider>
    </CollectionProvider>,
  );
  return userEvent.setup();
}

describe("CollectToggle", () => {
  afterEach(cleanup);

  it("is named after the park in both states and reflects aria-pressed", async () => {
    const user = setup();
    const button = screen.getByRole("button", { name: "Collect Zion" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(button).toHaveTextContent("Collect");
    await user.click(button);
    const after = screen.getByRole("button", { name: "✓ Collected Zion", hidden: true });
    expect(after).toHaveAttribute("aria-pressed", "true");
    await user.click(after);
    expect(screen.getByRole("button", { name: "Collect Zion", hidden: true })).toHaveAttribute("aria-pressed", "false");
  });

  it("calls onBeforeToggle with the previous state, and keeps a 44px minimum height at every size", async () => {
    const before = vi.fn();
    const user = setup({ onBeforeToggle: before, size: "sm" });
    const button = screen.getByRole("button", { name: "Collect Zion" });
    expect(button.className).toMatch(/min-h-11|min-h-12/);
    await user.click(button);
    expect(before).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole("button", { name: "✓ Collected Zion", hidden: true }));
    expect(before).toHaveBeenLastCalledWith(true);
  });

  it("merges a className", () => {
    setup({ className: "flex-1" });
    expect(screen.getByRole("button", { name: "Collect Zion" })).toHaveClass("flex-1");
  });
});
