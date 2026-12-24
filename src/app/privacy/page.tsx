import type { Metadata } from "next";
import Link from "next/link";
import { WISHLIST_LABEL } from "@/lib/wishlist";

export const metadata: Metadata = { title: "Privacy" };

const H2 = "font-display text-[22px] leading-tight font-semibold md:text-[26px]";
const P = "text-[15px] leading-relaxed text-muted-foreground md:text-base";
const LINK = "font-semibold text-accent-text underline underline-offset-2 hover:text-foreground";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className={H2}>{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col gap-8 px-4 py-10 md:py-16">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-[36px] leading-[1.05] font-semibold md:text-[52px]">Privacy</h1>
        <p className={P}>Last updated December 24, 2026</p>
      </header>

      <Section title="Without an account">
        <p className={P}>
          Your collected parks are saved only in this browser, in its local storage. Nothing about your collection is
          sent to us. Live park info from the National Park Service is fetched by our server, not by your browser.
        </p>
      </Section>

      <Section title="With an account">
        <p className={P}>When you sign in with Google, we store:</p>
        <ul className={`${P} list-disc space-y-1 pl-5`}>
          <li>Your name, email address and profile photo link, from Google.</li>
          <li>The parks you collect, and when you collected them.</li>
          <li>The parks you want to visit, and when you added them.</li>
          <li>Your share link code, and whether sharing is on.</li>
          <li>Your sign-in sessions, which include your IP address and browser user agent.</li>
          <li>The sign-in tokens Google gives us (used only to confirm it&rsquo;s you).</li>
        </ul>
        <p className={P}>
          We keep this to save your collection across devices and to show your shared page. We don&rsquo;t sell it or
          share it with anyone. The one exception is that your profile photo is loaded straight from Google, so Google
          sees that request from your browser.
        </p>
      </Section>

      <Section title="Who can see it">
        <p className={P}>
          Only you, unless you turn on sharing. If you do, anyone with the link can see your display name and the parks
          you&rsquo;ve collected. Nothing else is public. Your “{WISHLIST_LABEL}” list is never
          shown on your shared page. You can turn sharing off at any time on your account page.
        </p>
      </Section>

      <Section title="Cookies and storage">
        <p className={P}>
          Signing in sets one cookie that keeps you signed in. While you&rsquo;re being sent to Google and back, a
          short-lived cookie (a few minutes) protects the sign-in, then it&rsquo;s removed. Your browser also stores
          your collection, a cached copy of it for your account, and a few small settings, like whether you dismissed
          the sign-up prompts and the name you typed for a guest share link. If you try to save a park before signing up, your
          browser remembers that one park for up to 30 minutes. No ads, no analytics, no tracking.
        </p>
      </Section>

      <Section title="Deleting your data">
        <p className={P}>
          Go to <Link href="/account" className={LINK}>Account</Link>, then Delete account. That permanently removes
          your account, sessions, Google link and sign-in tokens, collected parks, “{WISHLIST_LABEL}” list and share link. Nightly backups keep
          a copy for up to 14 days before it&rsquo;s gone for good.
        </p>
      </Section>

      <Section title="Not the National Park Service">
        <p className={P}>
          This is a personal project. It is not affiliated with the National Park Service or any government agency.
        </p>
      </Section>

      <Section title="Questions">
        <p className={P}>
          Questions? Open an issue on the{" "}
          <a
            href="https://github.com/bakadev/national-parks-collector/issues"
            className={LINK}
            target="_blank"
            rel="noreferrer"
          >
            project&rsquo;s GitHub
          </a>
          .
        </p>
      </Section>
    </div>
  );
}
