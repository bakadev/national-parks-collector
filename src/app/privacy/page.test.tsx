import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import PrivacyPage, { metadata } from "@/app/privacy/page";

afterEach(cleanup);

describe("Privacy page", () => {
  it("has a Privacy title and heading", () => {
    render(<PrivacyPage />);
    expect(metadata.title).toBe("Privacy");
    expect(screen.getByRole("heading", { level: 1, name: "Privacy" })).toBeInTheDocument();
  });

  it("says what is stored with an account", () => {
    render(<PrivacyPage />);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/name, email address and profile photo/);
    expect(text).toMatch(/parks you collect/);
    expect(text).toMatch(/share link code/);
    expect(text).toMatch(/IP address and browser user agent/);
  });

  it("says guests stay in this browser", () => {
    render(<PrivacyPage />);
    expect(document.body.textContent).toMatch(/only in this browser/);
  });

  it("says who can see a shared page", () => {
    render(<PrivacyPage />);
    expect(document.body.textContent).toMatch(/anyone with the link can see your display name and the parks you.ve collected/);
  });

  it("explains deletion and links to the account page", () => {
    render(<PrivacyPage />);
    expect(document.body.textContent).toMatch(/Account, then Delete account/);
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute("href", "/account");
  });

  it("states there is no tracking and no NPS affiliation", () => {
    render(<PrivacyPage />);
    expect(document.body.textContent).toMatch(/No ads, no analytics, no tracking/);
    expect(document.body.textContent).toMatch(/not affiliated with the National Park Service/i);
  });

  it("shows the last updated date", () => {
    render(<PrivacyPage />);
    expect(screen.getByText("Last updated December 10, 2026")).toBeInTheDocument();
  });
});
