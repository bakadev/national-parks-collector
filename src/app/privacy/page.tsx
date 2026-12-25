import type { Metadata } from "next";
import Link from "next/link";
import { pageWidthClass } from "@/components/page-width";
import { cn } from "@/lib/utils";
import { WISHLIST_LABEL } from "@/lib/wishlist";

export const metadata: Metadata = { title: "Privacy" };

const H2 = "font-display text-[22px] leading-tight font-semibold md:text-[26px]";
const P = "text-[15px] leading-relaxed text-muted-foreground md:text-base";
const LINK = "font-semibold text-accent-text underline underline-offset-2 hover:text-foreground";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    // Desktop: headings on the left, so the page fills its width and the text stays a readable measure.
    <section className="flex flex-col gap-2.5 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-10 md:border-t md:border-border md:pt-8">
      <h2 className={H2}>{title}</h2>
      <div className="flex max-w-[72ch] flex-col gap-2.5">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className={cn(pageWidthClass, "flex flex-1 flex-col gap-8 px-4 py-10 md:px-6 md:pt-10 md:pb-16")}>
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-[36px] leading-[1.05] font-semibold md:text-[52px]">Privacy</h1>
        <p className={P}>Last updated December 24, 2026</p>
      </header>

      <Section title="Without an account">
        <p className={P}>
          Your collected parks are saved only in this browser, in its local storage. Live park info from the National
          Park Service is fetched by our server, not by your browser.
        </p>
        <p className={P}>
          If you open the Share page, your collected parks and any name you type there are sent to our server to draw
          the preview. We don’t store or log them. A guest link holds your parks and name in the link itself, so anyone
          who has it can see them, and we can’t turn it off.
        </p>
      </Section>

      <Section title="With an account">
        <p className={P}>When you sign in with Google, we store:</p>
        <ul className={`${P} list-disc space-y-1 pl-5`}>
          <li>Your name, email address and profile photo link, from Google.</li>
          <li>The parks you collect, and when you collected them.</li>
          <li>The visits you add: their dates and any notes you write, and which notes you show.</li>
          <li>The parks you want to visit, and when you added them.</li>
          <li>Your share link code, whether sharing is on, and what your shared page shows.</li>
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
          Only you, unless you turn on sharing. Copying or sharing your link turns sharing on. Previewing it never does.
          Then anyone with the link can see your display name, the parks you’ve collected and the order you collected
          them in, the map and the milestones you’ve earned, but never the dates you collected them. Nothing else is
          public until you choose it.
        </p>
        <p className={P}>
          Your visits and notes stay private unless you choose to show them. One switch shows how many times you
          visited each park and the year of your first visit, with the month and year on any note you share. Each note
          has its own switch. Nobody sees the exact day, or a note you haven’t switched on. Your “{WISHLIST_LABEL}”
          list is never shown.
        </p>
        <p className={P}>
          You choose whether your name, the map and your milestones are shown. Hiding your name also takes it off the
          link’s card and picture. You can turn sharing off at any time on the Share page.
        </p>
        <p className={P}>
          When you send a link, the app you send it in fetches a card with a picture: your name if it’s shown, how many
          parks you’ve collected, and the patches, map, badge or state you chose. That app may keep its copy, even
          after you turn sharing off or change what’s shown. The apps you send a link in may read the page to make its
          card, including any notes on it.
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
          your account, sessions, Google link and sign-in tokens, collected parks, visits and notes, “{WISHLIST_LABEL}” list and share link. Nightly backups keep
          a copy for up to 14 days before it&rsquo;s gone for good. Removing a park from your collection deletes its
          visits and notes too.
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
