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

  it("lists the Google sign-in tokens and deletes them too", () => {
    render(<PrivacyPage />);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/sign-in tokens Google gives us/);
    expect(text).toMatch(/Google link and sign-in tokens, collected parks/);
  });

  it("describes both cookies, the Google photo request and small settings", () => {
    render(<PrivacyPage />);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/one cookie that keeps you signed in/);
    expect(text).toMatch(/short-lived cookie \(a few minutes\)/);
    expect(text).toMatch(/profile photo is loaded straight from Google, so Google\s+sees that request from your browser/);
    expect(text).toMatch(/dismissed the sign-up prompts and the name you typed for a guest share link/);
  });

  it("mentions the Google photo request once, in the account section only", () => {
    render(<PrivacyPage />);
    const text = document.body.textContent ?? "";
    expect(text.match(/profile photo is loaded/g)).toHaveLength(1);
    const cookies = screen.getByRole("heading", { name: "Cookies and storage" }).parentElement!;
    expect(cookies.textContent).not.toMatch(/profile photo/);
  });

  it("says nightly backups keep a deleted account for up to 14 days", () => {
    render(<PrivacyPage />);
    const deleting = screen.getByRole("heading", { name: "Deleting your data" }).parentElement!;
    expect(deleting.textContent).toMatch(
      /Nightly backups keep a copy for up to 14 days before it.s gone for good\./,
    );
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
    expect(screen.getByText("Last updated December 24, 2026")).toBeInTheDocument();
  });

  it("covers the wishlist: what is stored, that it is private, the 30 minute memory and deletion", () => {
    const { container } = render(<PrivacyPage />);
    const text = container.textContent;
    expect(text).toContain("The parks you want to visit, and when you added them.");
    expect(text).toContain("Your “Want to go” list is never shown on your shared page.");
    expect(text).toContain("If you try to save a park before signing up, your browser remembers that one park for up to 30 minutes.");
    expect(text).toContain("collected parks, “Want to go” list and share link");
  });
});
