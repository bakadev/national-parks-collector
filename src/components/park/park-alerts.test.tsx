import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { NpsAlert } from "@/lib/nps/types";
import { ParkAlerts } from "./park-alerts";

const SHUTTLE: NpsAlert = {
  id: "a1",
  title: "Shuttle schedule change",
  description: "Shuttles run every 10 minutes.",
  category: "Information",
  url: "https://www.nps.gov/zion/planyourvisit/shuttle.htm",
};
const FLOODS: NpsAlert = {
  id: "a2",
  title: "Flash flood season",
  description: "Check the forecast before entering slot canyons.",
  category: "Caution",
  url: "",
};
const CLOSURE: NpsAlert = {
  id: "a3",
  title: "Kolob Canyons Road closed",
  description: "The road is closed for repairs.",
  category: "Park Closure",
  url: "https://www.nps.gov/zion/planyourvisit/conditions.htm",
};

afterEach(cleanup);

function triggers() {
  return within(screen.getByRole("region", { name: /Current alerts/ })).getAllByRole("button");
}

describe("ParkAlerts", () => {
  it("renders nothing for an empty list", () => {
    const { container } = render(<ParkAlerts alerts={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("heads the list with the count", () => {
    render(<ParkAlerts alerts={[SHUTTLE, FLOODS, CLOSURE]} />);
    const heading = screen.getByRole("heading", { level: 2, name: "Current alerts (3)" });
    expect(heading).toHaveAttribute("id", "park-alerts");
    expect(screen.getByText("Live from NPS")).toBeInTheDocument();
  });

  it("puts closures and danger first, otherwise keeping the original order", () => {
    const danger: NpsAlert = { ...FLOODS, id: "a4", title: "Rockfall danger", category: "Danger" };
    render(<ParkAlerts alerts={[SHUTTLE, FLOODS, CLOSURE, danger]} />);
    expect(triggers().map((b) => b.textContent)).toEqual([
      expect.stringContaining("Kolob Canyons Road closed"),
      expect.stringContaining("Rockfall danger"),
      expect.stringContaining("Shuttle schedule change"),
      expect.stringContaining("Flash flood season"),
    ]);
  });

  it("starts with every row closed and shows no description", () => {
    render(<ParkAlerts alerts={[SHUTTLE, FLOODS, CLOSURE]} />);
    for (const b of triggers()) expect(b).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(CLOSURE.description)).not.toBeInTheDocument();
    expect(screen.queryByText(SHUTTLE.description)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /More info/ })).not.toBeInTheDocument();
  });

  it("shows the description and More info link when a row is opened", () => {
    render(<ParkAlerts alerts={[SHUTTLE, FLOODS, CLOSURE]} />);
    fireEvent.click(screen.getByRole("button", { name: /Kolob Canyons Road closed/ }));
    expect(screen.getByText(CLOSURE.description)).toBeVisible();
    const more = screen.getByRole("link", { name: "More info ↗" });
    expect(more).toHaveAttribute("href", CLOSURE.url);
    expect(more).toHaveAttribute("target", "_blank");
    expect(more).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("lets two rows be open at once", () => {
    render(<ParkAlerts alerts={[SHUTTLE, FLOODS, CLOSURE]} />);
    fireEvent.click(screen.getByRole("button", { name: /Kolob Canyons Road closed/ }));
    fireEvent.click(screen.getByRole("button", { name: /Shuttle schedule change/ }));
    expect(screen.getByText(CLOSURE.description)).toBeVisible();
    expect(screen.getByText(SHUTTLE.description)).toBeVisible();
  });

  it("shows no More info link unless the URL is an nps.gov https link", () => {
    render(<ParkAlerts alerts={[{ ...CLOSURE, url: "javascript:alert(1)" }]} />);
    fireEvent.click(screen.getByRole("button", { name: /Kolob Canyons Road closed/ }));
    expect(screen.getByText(CLOSURE.description)).toBeVisible();
    expect(screen.queryByRole("link", { name: /More info/ })).not.toBeInTheDocument();
  });

  it("shows an alert with nothing to open as a plain row: icon and title, no trigger or chevron", () => {
    const bare: NpsAlert = { ...FLOODS, id: "a5", title: "Visitor center closed today", description: "", url: "javascript:void(0)" };
    const linkOnly: NpsAlert = { ...SHUTTLE, id: "a6", title: "Road work", description: " ", url: SHUTTLE.url };
    render(<ParkAlerts alerts={[bare, linkOnly]} />);
    const section = screen.getByRole("region", { name: "Current alerts (2)" });
    expect(within(section).queryByRole("button", { name: /Visitor center closed today/ })).not.toBeInTheDocument();
    const row = within(section).getByRole("heading", { level: 3, name: /Visitor center closed today/ }).closest("[data-slot=alert-row]")!;
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByRole("img", { name: "Information" })).toBeInTheDocument();
    expect(row.querySelector("[data-slot=accordion-trigger-icon]")).toBeNull();
    // A link alone is still worth opening.
    fireEvent.click(within(section).getByRole("button", { name: /Road work/ }));
    expect(within(section).getByRole("link", { name: "More info ↗" })).toHaveAttribute("href", SHUTTLE.url);
  });

  it("labels warning rows with the warning icon and others with the information icon", () => {
    render(<ParkAlerts alerts={[SHUTTLE, CLOSURE]} />);
    expect(within(screen.getByRole("button", { name: /Kolob/ })).getByRole("img", { name: "Warning" })).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /Shuttle/ })).getByRole("img", { name: "Information" })).toBeInTheDocument();
  });
});
