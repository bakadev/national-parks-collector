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

  const section = (name: string) => {
    render(<PrivacyPage />);
    return screen.getByRole("heading", { name }).parentElement!.textContent!.replace(/\s+/g, " ");
  };

  it("says guests stay in this browser, except to draw a share preview", () => {
    const text = section("Without an account");
    expect(text).toMatch(/only in this browser/);
    expect(text).toContain(
      "If you open the Share page, your collected parks and any name you type there are sent to our server to draw the preview. We don’t store or log them.",
    );
    expect(text).toContain("A guest link holds your parks and name in the link itself, so anyone who has it can see them, and we can’t turn it off.");
  });

  it("says what sharing shows, what turns it on, what the switches hide, and that cards may be kept", () => {
    const text = section("Who can see it");
    expect(text).toContain("Copying or sharing your link turns sharing on. Previewing it never does.");
    expect(text).toContain("the map and the milestones you’ve earned");
    expect(text).toContain("You choose whether your name, the map and your milestones are shown.");
    expect(text).toContain("Hiding your name also takes it off the link’s card and picture.");
    expect(text).toContain("never the dates you collected them");
    expect(text).toContain("the app you send it in fetches a card with a picture");
    expect(text).toContain("may keep its copy, even after you turn sharing off or change what’s shown");
    expect(text).toContain("turn sharing off at any time on the Share page.");
  });

  it("says the choice of what to show is stored", () => {
    expect(section("With an account")).toContain("Your share link code, whether sharing is on, and what your shared page shows.");
  });

  it("says who can see a shared page", () => {
    render(<PrivacyPage />);
    expect(document.body.textContent).toMatch(/anyone with the link can see your display name, the parks\s+you.ve collected/);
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
    expect(text).toContain("Your “Want to go” list is never shown.");
    expect(text).toContain("If you try to save a park before signing up, your browser remembers that one park for up to 30 minutes.");
    expect(text).toContain("collected parks, visits and notes, “Want to go” list and share link");
  });

  it("covers visits: what is stored, and that they go with the park", () => {
    const { container } = render(<PrivacyPage />);
    expect(container.textContent).toContain("The visits you add: their dates and any notes you write, and which notes you show.");
    expect(container.textContent).toContain("Removing a park from your collection deletes its visits and notes too.");
  });

  it("says what showing visits and notes reveals", () => {
    const { container } = render(<PrivacyPage />);
    const text = container.textContent!.replace(/\s+/g, " ");
    expect(text).toContain(
      "Your visits and notes stay private unless you choose to show them. One switch shows how many times you visited each park and the year of your first visit, with the month and year on any note you share. Each note has its own switch. Nobody sees the exact day, or a note you haven’t switched on. Your “Want to go” list is never shown.",
    );
    expect(text).toContain("The apps you send a link in may read the page to make its card, including any notes on it.");
    expect(text).toContain("any notes you write, and which notes you show");
    expect(text).not.toMatch(/your notes and your .* never shown/);
  });
});
