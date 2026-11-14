import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { Patch } from "@/components/patch";

describe("Patch", () => {
  afterEach(cleanup);

  test("labels an uncollected park", () => {
    render(<Patch slug="zion" name="Zion" collected={false} size="md" />);
    expect(
      screen.getByRole("img", { name: "Zion National Park patch, not yet collected" }),
    ).toBeInTheDocument();
  });

  test("draws the park name and the NATIONAL PARK line", () => {
    render(<Patch slug="zion" name="Zion" collected size="md" />);
    expect(screen.getByText("ZION")).toBeInTheDocument();
    expect(screen.getByText("· NATIONAL PARK ·")).toBeInTheDocument();
  });

  test("fades an uncollected patch to grayscale", () => {
    render(<Patch slug="zion" name="Zion" collected={false} size="md" />);
    const wrapper = screen.getByRole("img");
    expect(wrapper.getAttribute("style")).toContain("grayscale(1)");
  });

  test("sets a long name on two lines", () => {
    render(
      <Patch slug="black-canyon-of-the-gunnison" name="Black Canyon of the Gunnison" collected size="xl" />,
    );
    expect(screen.getByText("BLACK CANYON")).toBeInTheDocument();
    expect(screen.getByText("OF THE GUNNISON")).toBeInTheDocument();
  });
});
