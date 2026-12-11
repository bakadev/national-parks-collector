# Accounts, a database, and live share links

Status: approved by the owner · 2026-12-10

## Why

The site started as a quick proof of concept, so each visitor's collection lives in their browser's localStorage. That means a collection is stuck on one device: open the site on a phone and you start from zero. The owner wants people to be able to create an account (Google sign-in) and have their collection saved on the server, so it's the same everywhere.

Moving to the database also lets sharing improve. A shared collection should show the person's name from their profile and stay up to date, instead of being a frozen link with a typed-in name.

## Goals

- Anyone can sign in with Google. Their collection is saved in Postgres and is the same on every device and browser.
- Collecting still works **without** an account, saved in the browser as today.
- Visitors who aren't signed in are told, clearly and calmly, that their collection is only saved in this browser, and invited to sign in.
- **Signing up** merges the browser's collection into the new account, so nobody loses parks they collected before signing up. Signing into an account that already exists never changes it: parks picked while signed out are discarded, with a short note. *(Owner's call, 2026-12-10.)*
- Every account has a **display name**: it starts as the name Google provides, and the person can edit it, or add one if Google didn't send one.
- Each signed-in person has **one live share link** that always shows their current collection and display name. They can turn it off or reset it.
- A new **Account** page holds the name, sharing controls, sign-out and account deletion.

## Non-goals (not now)

- Other ways to sign in: email links, passkeys, Apple, passwords. Better Auth can add these later.
- Uploading a profile photo or choosing a username.
- Friends, following, leaderboards, public profiles, or anything that makes collections discoverable. The site stays `noindex`.
- An admin dashboard.
- Working offline. The owner dropped the "must work without a network" rule on 2026-12-10. Signed-out collecting still happens to work offline, but signed-in collecting may need the network.

## Anti-goals (failure even if it "works")

- **Losing anyone's parks**: during a merge, a failed save, or a sign-out. (Guest parks discarded when signing into an existing account are the owner's deliberate exception, 2026-12-10: the account is the record.)
- **Forcing sign-in to collect**, or nagging. The nudge is one quiet strip plus at most two one-time sheets.
- **Showing anyone's email or Google photo on a public share page.** A share page shows the display name and the parks, nothing more.
- **Breaking share links already sent**: today's `/share?c=…&n=…` links keep working forever.
- **Secrets in the repo or the image**: the Google secret, Better Auth secret and database password only ever live in `.env.local` on the owner's machine and in the server's `.env`.
- **The map, collection or milestones depending on the NPS key** (project rule, unchanged).

## Constraints

- Next.js 16 (App Router, standalone output), React 19, shadcn/ui on Base UI, Tailwind 4, Node 24. Vitest + Testing Library for unit tests, Playwright (Chromium + WebKit phone) for e2e.
- Work test-first. Tests, lint, typecheck and build stay green before every commit.
- Deployed as a Docker image to the owner's Hostinger VPS (8 GB RAM, shared with other apps) through GitHub Actions on push to `main`, behind Nginx Proxy Manager on the external `proxy` network. The server's `docker-compose.yml` is a **manual copy** of `docker-compose.prod.yml`. Nothing on the VPS, DNS or proxy changes without the owner's go-ahead, and the owner types every secret themselves.
- Match the approved look (`design/canvas/`, decisions in `docs/HANDOFF.md`). Before designing any new UI, look up references on Mobbin (owner's standing preference).
- Google OAuth client already exists (project `nationparkscollector`, client "National Parks Collector web"). Authorized origins: `https://nationalparkscollector.com`, `http://localhost:3100`. Redirect URIs: the same with `/api/auth/callback/google`. The consent screen is in **Testing** mode (only listed test users can sign in) until the owner publishes it. The scopes are only `openid email profile`, so no Google review should be needed.
- `.env.local` already holds `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `BETTER_AUTH_SECRET`.

## Approaches considered

1. **Better Auth + Drizzle** (chosen). Better Auth's CLI generates its tables (user, session, account, verification) as a Drizzle schema. Our tables sit alongside them in Drizzle. Queries are type-checked, and migrations are versioned SQL files in the repo, applied when the container starts.
2. **Better Auth's built-in Postgres access with plain SQL.** Fewer dependencies, but our queries aren't type-checked and we'd hand-roll the migration runner.
3. **Prisma.** The owner's usual choice, but it adds an engine to the standalone Docker image and a generate step to the build: heavy for three small tables.

The owner picked 1, on the recommendation that type-checked queries and versioned migrations suit this test-first project and protect real users' data on each deploy. Running Postgres ourselves on the VPS (rather than Supabase, Neon or similar) was decided earlier: it costs nothing extra, never pauses, and keeps data on the owner's server. Better Auth was chosen over Firebase Auth so sign-in shows the site's own domain and users live in the same database.

## What was decided

### Data

- **Postgres** runs as a second container in the app's compose stack. Data lives in a named Docker volume. It joins a private network shared with the app only. It is not on `proxy`, and it publishes no host port.
- **Better Auth tables** as generated by its CLI for Drizzle (`user`, `session`, `account`, `verification`). The **display name is Better Auth's `user.name`**, filled from Google at sign-up. Google's name must **not** overwrite an edited name on later sign-ins (Better Auth's `overrideUserInfoOnSignIn` stays off). The Google photo (`user.image`) is used only for the header avatar.
- **`collected_park`**: `user_id` (FK to `user`, cascade delete), `park_slug`, `collected_at` (timestamptz). Primary key `(user_id, park_slug)`. Un-collecting deletes the row.
- **`share_link`**: `user_id` (PK, FK cascade), `code` (unique, random, URL-safe, unguessable, about 10 characters), `enabled` (boolean, default true), `created_at`. Created the first time it's needed. Resetting replaces the code.
- Only park slugs that exist in `src/data/parks` are ever stored (validate on the server).

### Signed-out visitors (unchanged storage)

- Collecting works exactly as today, in localStorage under `parks-collector:v1`.
- **Nudge A, quiet strip:** on Home (below the hero, above the stats) and on Collection, only while signed out. Copy: "Saved in this browser only. **Sign in** to keep your parks on every device." It has a Sign in action and a close button. Closing hides it for the rest of the browser session (sessionStorage).
- **Nudge C, one-time sheet:** after the celebration for the visitor's **first** park closes, a sheet shows that park's patch, "{Park} is in your collection", "Right now it's only saved in this browser. Sign in to keep it, and see it on any device.", a **Continue with Google** button and **Not now**. It's shown at most **twice** ever (remembered in localStorage). *Builder-check call:* the first showing follows the first celebration a signed-out visitor sees after launch. That's normally the first park, or for someone who already had parks, their next collect. The second showing follows the next celebration that unlocks a milestone **other than** "First park" (milestone #1 celebrates together with the first park, so it doesn't count). Bottom sheet on phones, dialog on desktop, matching the app's existing patterns.
- **Header:** signed out shows a **Sign in** button. Signed in shows the Google photo (initial as fallback) as a menu with **Account** and **Sign out**. The existing More menu (Share, etc.) stays.
- The approved mockups for A, C and the Account page are in `.superpowers/brainstorm/83724-1796949096/content/signup-nudge-v2.html` (local, gitignored). Mobbin references: Raycast (strip), Riveo and Warby Parker (sheet), Craft and How We Feel (settings).

### Signing in and merging

- Sign-in is Google only, through Better Auth's social sign-in, returning to the page the person started from.
- Guest parks are merged **only at signup**, into the brand-new account: the union of both, keeping the **earliest** `collected_at` for parks in both. A merge never removes a park. After a successful merge, the device's guest collection is cleared. If the merge fails, the guest parks are kept for that user and the merge is retried on the next page load. *(Owner's call, 2026-12-10, replacing "every sign-in merges".)*
- **An existing account is never altered by guest parks.** When someone signs into an account that already existed, the parks picked while signed out are discarded: they are cleared from the browser and a short note says "You already have a collection, so parks picked while signed out weren’t added." With no guest parks there is no note.
- The server enforces this: creating a user grants a one-time signup-merge allowance (table `signup_merge`), tied to the session the account was created in and valid for 24 hours. The merge uses it up in the same transaction; without it the merge answers 409 `{ error: "existing_account" }` and changes nothing.
- While signed in, the account is the source of truth. The guest collection isn't shown or changed.

### Signed-in collecting

- A new store implementing the existing `CollectionStore` interface (`src/lib/collection/types.ts`) replaces `LocalStorageStore` when a session exists. The map, patches, milestones and celebrations don't change.
- Pages stay statically rendered. The signed-in collection loads from the server after the page is up. A per-user cached copy in localStorage paints immediately, so the map doesn't flash empty for returning users.
- Collecting and un-collecting update the screen at once and save in the background. If a save fails, the change is rolled back and the person is told quietly, for example with a toast. Changes from another tab or device show up on the next load or when the tab regains focus. Live push is not needed.

### Signing out

- Sign-out ends the session and clears that user's cached copy from the device. The device then shows its (empty) guest collection. This is so a shared or borrowed device doesn't keep showing someone's parks.

### Sharing

- **Signed in:** the share dialog shows the person's live link, `https://nationalparkscollector.com/c/{code}`, with Copy, the system share sheet where available, and a preview link. There's no name field. If sharing is off, the dialog says so and offers to turn it on.
- **`/c/{code}`** is a server-rendered, `noindex` page that reads the database. It shows the same view as today's shared page: heading with the display name, counts, map, earned milestones, patches by region, and the "Start your own collection" card. Because dates are known, a completed state's art uses the real earliest-collected park. Unknown or disabled codes show a calm "This collection isn't shared" page with a link to the map. Link previews (Open Graph, text only) use the display name and counts, as today.
- If the display name is empty, the title falls back to the existing nameless wording ("A shared collection").
- **Signed out:** the share dialog and `/share?c=…&n=…` links work exactly as today, and old links keep working forever.

### Account page (`/account`)

- Signed-in only. A signed-out visit shows a short "Sign in to see your account" page with the sign-in button.
- Layout as in the approved mockup: one centred column (about 560px on desktop) of grouped cards.
  - **Profile:** display name field. Trimmed, 1 to 40 characters, saved explicitly. Note: "Shown on your shared collection."
  - **Sharing:** "Share my collection" switch, the link with Copy, **Reset link**, and the note "Anyone with the link can see your parks."
  - **Signed in with Google:** the email, and Sign out with the note "Your parks stay saved to your account."
  - **Danger zone:** **Delete account**. A confirmation dialog explains that it permanently removes the account and saved parks. On confirm, the user, sessions, Google link, collected parks and share link are deleted (cascade), and the person lands signed out on Home with an empty guest collection.

### Site footer (owner's request, 2026-12-10)

- A footer on every page, designed from Mobbin references: the logo and name with a one-line tagline, short link columns (Explore: Map, Collection, Share; Your account: Sign in or Account and Sign out; About: Privacy, NPS), and a bottom strip with "© {year} National Parks Collector" and "Not affiliated with the National Park Service." Deep green band in light mode, card colour in dark mode.

### One address: `nationalparkscollector.com`

- The site has no users yet (owner, 2026-12-10), so there is **no import flow** for collections on other addresses.
- `www.nationalparkscollector.com` and `parks.bakadev.cloud` both **redirect** (301) to `https://nationalparkscollector.com` through Nginx Proxy Manager redirection hosts. This keeps sign-in, cookies and browser storage on one address. The owner approved the `www` redirect on 2026-12-10, and the old address will follow with their go-ahead. No app code depends on these redirects.

### Rollout

- **No feature switch** (owner's call): the release that adds the database and sign-in requires Postgres and the auth settings to be present. The app fails its health check without them, so the deploy fails rather than shipping a half-working site.
- **Order:**
  1. The owner adds the new server settings (see Deploy).
  2. The release is merged and pushed with the owner's go-ahead.
  3. The new `docker-compose.prod.yml` is copied to the server.
  4. The workflow is re-run if the first deploy raced the copy.
- Until the consent screen is published, only Google test users can sign in. The owner adds their own account as a test user to verify on the live site, then publishes.

### Deploy and operations

- `docker-compose.prod.yml` gains:
  - a `db` service on the official Postgres image, container `national-parks-collector-db`, named volume `national-parks-collector-pgdata`, a `pg_isready` healthcheck, a memory cap (about 256 MB), and a private network shared with the app;
  - an app `depends_on` the db being healthy.
- Following the existing rules, everything is prefixed `national-parks-collector` and no host ports are published.
- The server `.env` gains four values, typed in by the owner: `POSTGRES_PASSWORD` (hex, so it is URL-safe), `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The compose file derives the rest: database `parks`, user `parks`, `DATABASE_URL=postgres://parks:${POSTGRES_PASSWORD}@db:5432/parks`, and `BETTER_AUTH_URL=https://nationalparkscollector.com`.
- Migrations apply automatically when the app container starts, before the server takes traffic. The build itself never needs a database, so CI and the image build stay database-free.
- **Backups:** a nightly `pg_dump` on the VPS into `/opt/docker/national-parks-collector/backups/`, keeping 14 days, documented in the local deployment guide for the owner to install. `docs/deployment.md` drops its "nothing to back up" line.
- Local development: `compose.yaml` gains a Postgres service for dev. `npm run dev` on the host uses a local `DATABASE_URL` in `.env.local`, pointing at that container.
- The owner publishes the Google consent screen (Testing → In production) after sign-in is verified on the live site.
- *Builder-check call:* a simple **`/privacy`** page is in scope: what's stored (Google name, email and photo, collected parks, share code), why, that the display name and parks are visible to anyone with an enabled share link, and how to delete everything (Account → Delete account). It's linked from the footer and the sign-in sheet, and entered in Google's branding settings, along with the home page, before publishing. The owner reviews the wording.

## Left to the builder

- Exact Postgres and library versions (check current docs with Context7). How Drizzle migrations run inside the standalone image (for example, a small start script using Drizzle's migrator before `server.js`).
- API shape for collection reads, toggles, merge, profile and sharing (route handlers or server actions), plus validation and auth checks on each.
- How the signed-in store caches, rolls back and refetches, and how the provider switches stores when the session changes.
- How tests reach a real Postgres (for example, a disposable container in CI and locally). How e2e tests sign in without Google (for example, a test-only sign-in path that exists only when an explicit test flag is set and never in production builds).
- Whether `/api/health` also checks the database. It must not cause restart loops if Postgres is briefly down.
- Component structure, copy polish within the decided wording, and the toast pattern.
- Updating `docs/HANDOFF.md` (status, decisions, deviations) and the local `docs/deployment.md` for the new stack.
