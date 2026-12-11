# Accounts, Postgres and Live Share Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Google sign-in with collections saved in Postgres, a calm sign-up nudge for guests, an Account page, and one live share link per person.

**Architecture:** Better Auth (Google only) and our own two tables live in one Postgres, accessed through Drizzle. The client keeps the existing `CollectionStore` seam: guests keep `LocalStorageStore`; signed-in people get a new `AccountStore` that talks to small `/api/me/*` route handlers, paints from a per-user cache, saves optimistically and rolls back on failure. Pages stay static; only `/c/[code]` and the APIs read the database on the server. Migrations run once at server start from `instrumentation.ts`.

**Tech Stack:** Next.js 16.4 App Router (standalone), React 19.3, better-auth 1.7.x, drizzle-orm 0.45.x + drizzle-kit 0.31.x, pg 8.x, Postgres 16-alpine, shadcn/ui (Base UI) + sonner, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-accounts-and-database-design.md` (approved 2026-12-10). Read it before any task.

## Global Constraints

- Node 24 (`nvm use`). Before every commit: `npm test`, `npm run lint`, `npm run typecheck`, `NPS_API_KEY= npm run build` all green.
- Test-first: every task starts with a failing test.
- `npm run build` must never need a database or any secret. The DB client and the auth instance are created lazily (`getDb()`, `getAuth()`), never at module load.
- Secrets (`BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_SECRET`, `POSTGRES_PASSWORD`, `DATABASE_URL`) are server-only. Never `NEXT_PUBLIC_`, never logged, never committed. Read them only in `src/server/**`.
- Only slugs for which `getPark(slug)` is truthy are ever stored or returned.
- Display name: trimmed, 1–40 characters (reuse `SHARE_NAME_MAX = 40`).
- Guest storage key stays `parks-collector:v1`. Account cache key: `parks-collector:account:{userId}`. Banner dismissal: sessionStorage `parks-collector:nudge-strip`. Sheet count: localStorage `parks-collector:nudge-sheet`.
- Copy fixed by the spec, verbatim:
  - Strip: "Saved in this browser only. **Sign in** to keep your parks on every device."
  - Sheet: "{Park} is in your collection" / "Right now it's only saved in this browser. Sign in to keep it, and see it on any device." / "Continue with Google" / "Not now"
  - Account notes: "Shown on your shared collection." · "Anyone with the link can see your parks." · "Your parks stay saved to your account."
  - Unknown share code: "This collection isn't shared"
- Share pages never show email or the Google photo. `/c/*` and `/account` are `noindex` (robots already disallows all; also set `robots: { index: false }` metadata).
- Old `/share?c=…&n=…` links and the signed-out share dialog are unchanged.
- Before building any new UI component, look up references on Mobbin (owner's standing rule); the approved mockup is `.superpowers/brainstorm/83724-1796949096/content/signup-nudge-v2.html`.
- Don't push, and don't touch the VPS, DNS or proxy. The owner pushes the release.
- Log decisions and deviations in `docs/HANDOFF.md` → Deviations log.

## Review Focus

1. **Rapid toggles while a save is in flight** (collect then un-collect the same park within 100 ms, flaky network): the screen and the database must end in the same state; a late failure must not roll back to a stale state. → Task 5, `serializes saves per park and rolls back only its own change`.
2. **A different person signs in on the same device** (A signs out, B signs in): B never sees A's cached parks, and A's guest leftovers aren't merged into B. → Task 6, `switching users never shows the previous user's cache`.
3. **Merge payloads with junk** (unknown slugs, unparseable or future dates, 500 entries): unknown slugs dropped, bad dates replaced with now, future dates clamped to now, no 500. → Task 3 and Task 4 tests.
4. **Delete account with a session older than Better Auth's fresh-session window**: the person gets a clear "Sign in again to delete your account" message, not a silent failure. → Task 10, `asks to sign in again when deletion needs a fresh session`.
5. **Hostile or odd share codes and names** (`/c/%00`, 200-char codes, a name with `<script>`): calm not-shared page, never a 500; names render as text. → Task 9 tests.

---

## File map

| Path | Responsibility |
|---|---|
| `src/server/env.ts` | Reads and validates server env; `serverEnv()` throws a clear error naming the missing variable. |
| `src/server/db/schema.ts` | Drizzle tables: Better Auth's generated tables + `collectedPark`, `shareLink`. |
| `src/server/db/client.ts` | `getDb()` lazy singleton over a `pg.Pool`. |
| `src/server/db/migrate.ts` | `runMigrations()` using `drizzle-orm/node-postgres/migrator`. |
| `drizzle/` | Generated SQL migrations (committed). |
| `drizzle.config.ts` | drizzle-kit config. |
| `src/instrumentation.ts` | `register()` runs migrations once on the Node runtime. |
| `src/server/auth.ts` | `getAuth()` lazy Better Auth instance; `getSessionUser(headers)`. |
| `src/lib/auth-client.ts` | `authClient` (better-auth/react). |
| `src/app/api/auth/[...all]/route.ts` | Better Auth handler. |
| `src/app/api/test/sign-in/route.ts` | E2E-only sign-in; 404 unless `E2E_AUTH=1`. |
| `src/server/collection-repo.ts` | Collection reads/writes/merge. |
| `src/server/share-repo.ts` | Share link create/toggle/reset/lookup. |
| `src/server/profile-repo.ts` | Display name update. |
| `src/server/validate.ts` | `cleanDisplayName`, `normalizeCollectedAt`, `knownSlug`. |
| `src/app/api/me/**/route.ts` | Authenticated JSON API. |
| `src/lib/collection/account-api.ts` | Typed fetch wrapper for `/api/me/*`. |
| `src/lib/collection/account-store.ts` | `AccountStore implements CollectionStore`. |
| `src/components/session-collection-provider.tsx` | Picks guest vs account store, runs merge, handles sign-out. |
| `src/components/app-providers.tsx` | Client wrapper used by `layout.tsx` (providers + Toaster + nudge sheet). |
| `src/components/account/*` | Header account menu, sign-in button, Account page sections. |
| `src/components/nudge/*` | Strip (A), sheet (C), `nudge-rules.ts`. |
| `src/components/share/shared-collection-view.tsx` | Shared page body reused by `/share` and `/c/[code]`. |
| `src/app/c/[code]/page.tsx`, `src/app/account/page.tsx`, `src/app/privacy/page.tsx` | New pages. |
| `src/test/db.ts` | Test DB helper: migrate once, `resetDb()`, `createTestUser()`. |

---

### Task 1: Database foundation

**Files:**
- Create: `drizzle.config.ts`, `src/server/env.ts`, `src/server/db/schema.ts`, `src/server/db/client.ts`, `src/server/db/migrate.ts`, `src/instrumentation.ts`, `src/test/db.ts`, `src/server/db/schema.db.test.ts`, `drizzle/*` (generated)
- Modify: `package.json`, `compose.yaml`, `vitest.config.mts`, `.github/workflows/deploy.yml` (test job), `.env.example` (create if missing, names only), `CLAUDE.md` (Run section)

**Interfaces:**
- Produces: `serverEnv(): { DATABASE_URL: string; BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string; GOOGLE_CLIENT_ID: string; GOOGLE_CLIENT_SECRET: string; E2E_AUTH: boolean }`; `getDb(): NodePgDatabase<typeof schema>`; `runMigrations(): Promise<void>`; tables `user`, `session`, `account`, `verification`, `collectedPark` (`collected_park`), `shareLink` (`share_link`); test helpers `testDb()`, `resetDb()`, `createTestUser(overrides?: { name?: string; email?: string }): Promise<{ id: string }>`.

- [ ] **Step 1: Install** `better-auth drizzle-orm pg` and dev `drizzle-kit @types/pg auth` (check current versions with Context7 first).
- [ ] **Step 2: Dev Postgres.** Add a `db` service to `compose.yaml`: `postgres:16-alpine`, user/db `parks`, password `parks` (dev only), host port `${NPC_DB_PORT:-5433}:5432`, named volume `npc-dev-pgdata`, `pg_isready` healthcheck. Add `web.depends_on: db (service_healthy)` and `DATABASE_URL=postgres://parks:parks@db:5432/parks` for the container. Also create database `parks_test` via an init script in `docker/dev-db-init.sql`.
- [ ] **Step 3: Write the failing test** `src/server/db/schema.db.test.ts` (`// @vitest-environment node`):

```ts
it("migrations create the app tables", async () => {
  const rows = await testDb().execute(sql`select table_name from information_schema.tables where table_schema='public'`);
  expect(rows.rows.map((r) => r.table_name)).toEqual(expect.arrayContaining(["user","session","account","verification","collected_park","share_link"]));
});
it("collected_park cascades when the user is deleted", async () => {
  const u = await createTestUser();
  await testDb().insert(collectedPark).values({ userId: u.id, parkSlug: "zion", collectedAt: new Date() });
  await testDb().delete(user).where(eq(user.id, u.id));
  expect(await testDb().select().from(collectedPark)).toHaveLength(0);
});
it("share_link codes are unique", async () => { /* two users, same code → insert rejects */ });
```

- [ ] **Step 4: Run** `npm test -- schema.db` → FAIL (modules missing).
- [ ] **Step 5: Implement.**
  - `src/server/auth.ts` minimal config (database adapter + google provider) so `npx auth@latest generate --adapter drizzle --dialect pg --output src/server/db/auth-schema.ts` can generate Better Auth's tables; re-export them from `schema.ts`.
  - `collectedPark`: `user_id text FK→user.id on delete cascade`, `park_slug text`, `collected_at timestamptz not null`, PK `(user_id, park_slug)`.
  - `shareLink`: `user_id text PK FK cascade`, `code text unique not null`, `enabled boolean not null default true`, `created_at timestamptz not null default now()`.
  - `npx drizzle-kit generate` → `drizzle/`.
  - `runMigrations()` uses `migrationsFolder = process.env.MIGRATIONS_DIR ?? path.join(process.cwd(), "drizzle")`.
  - `instrumentation.ts`: `if (process.env.NEXT_RUNTIME === "nodejs") await (await import("./server/db/migrate")).runMigrations()`. A failure throws (the server must not start).
  - `src/test/db.ts` uses `TEST_DATABASE_URL`; if unset it throws `"TEST_DATABASE_URL is not set. Run: docker compose up -d db"`. Vitest `globalSetup` migrates the test DB once; `resetDb()` truncates `user` cascade in `beforeEach`.
  - Scripts: `"db:generate": "drizzle-kit generate"`.
  - CI test job: add a `postgres:16-alpine` service and `TEST_DATABASE_URL`.
  - CLAUDE.md Run: `docker compose up -d db` before `npm test`; `TEST_DATABASE_URL=postgres://parks:parks@localhost:5433/parks_test` in `.env.local`.
- [ ] **Step 6: Run** `npm test` → all pass; `NPS_API_KEY= DATABASE_URL= npm run build` → succeeds (instrumentation does not run at build).
- [ ] **Step 7: Commit** `feat: Postgres and Drizzle schema with migrations at startup`.

### Task 2: Better Auth server, client and e2e sign-in

**Files:**
- Create: `src/server/auth.ts` (finish), `src/lib/auth-client.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/api/test/sign-in/route.ts`, `src/server/auth.db.test.ts`, `src/app/api/test/sign-in/route.test.ts`

**Interfaces:**
- Consumes: `getDb`, `serverEnv`, schema.
- Produces: `getAuth()`; `getSessionUser(headers: Headers): Promise<{ id: string; name: string; email: string; image: string | null } | null>`; `authClient` with `useSession`, `signIn.social`, `signOut`, `deleteUser`; `signInWithGoogle(callbackURL?: string): Promise<void>` helper in `auth-client.ts` (defaults to `location.pathname + location.search`).

- [ ] **Step 1: Failing tests.**
  - `auth.db.test.ts`: with `testUtils` headers for a saved user, `getSessionUser(headers)` returns `{ id, name }`; with empty headers returns `null`.
  - `auth.db.test.ts`: `getAuth().options.user?.deleteUser?.enabled === true`, the Google provider is present, and `socialProviders.google.overrideUserInfoOnSignIn` is falsy, so an edited name survives later sign-ins.
  - `route.test.ts`: `POST /api/test/sign-in` returns 404 when `E2E_AUTH` is unset, and 404 when `NODE_ENV=production` and `E2E_AUTH` unset.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** `betterAuth({ baseURL: BETTER_AUTH_URL, secret, database: drizzleAdapter(getDb(), { provider: "pg", schema }), socialProviders: { google: { clientId, clientSecret, prompt: "select_account" } }, user: { deleteUser: { enabled: true } }, plugins: [...(E2E_AUTH ? [testUtils()] : []), nextCookies()] })`. The handler route wraps lazily: `GET = (req) => toNextJsHandler(getAuth()).GET(req)` (same for POST). The test sign-in route, when enabled, takes `{ email, name }`, creates/saves the user with `ctx.test`, sets the cookies from `ctx.test.getCookies`, returns `{ id }`.
- [ ] **Step 4: Run** → PASS; build still green with no env.
- [ ] **Step 5: Commit** `feat: Google sign-in with Better Auth`.

### Task 3: Server repositories

**Files:**
- Create: `src/server/validate.ts`, `src/server/validate.test.ts`, `src/server/collection-repo.ts`, `src/server/share-repo.ts`, `src/server/profile-repo.ts`, `src/server/repos.db.test.ts`

**Interfaces:**
- Produces:
  - `knownSlug(slug: unknown): slug is string`
  - `normalizeCollectedAt(value: unknown, now?: Date): Date` (invalid → now; future → now)
  - `cleanDisplayName(value: unknown): string | null` (trim; null if empty or > 40)
  - `getCollection(userId: string): Promise<CollectionData>`
  - `setCollected(userId: string, slug: string, collectedAt: Date | null): Promise<void>` (null deletes; insert keeps an existing row's date: `on conflict do nothing`)
  - `mergeCollection(userId: string, parks: Record<string, { collectedAt: string }>): Promise<CollectionData>` (one transaction; `on conflict do update set collected_at = least(...)`)
  - `getShare(userId: string): Promise<{ code: string; enabled: boolean }>` (creates on first call)
  - `setShareEnabled(userId: string, enabled: boolean): Promise<{ code: string; enabled: boolean }>`
  - `resetShare(userId: string): Promise<{ code: string; enabled: boolean }>`
  - `findShared(code: string): Promise<{ name: string; data: CollectionData } | null>` (null when unknown, disabled, or code fails `/^[A-Za-z0-9_-]{10}$/`)
  - `setDisplayName(userId: string, name: string): Promise<void>`
  - Share code: 10 chars from `crypto.randomBytes(8)` base64url, retried on unique violation.

- [ ] **Step 1: Failing tests** (`repos.db.test.ts`, node env):
  - `mergeCollection` keeps the earlier date for a park in both, adds guest-only parks, never removes account-only parks.
  - `mergeCollection` drops `"not-a-park"`, replaces `"garbage"` dates with now, clamps `2099-…` to now (Review Focus 3); 500 entries complete without error.
  - `setCollected(id, "zion", null)` removes; collecting twice keeps the first date.
  - `getShare` returns the same code twice; `resetShare` changes it and the old code then returns `null` from `findShared`; disabled → `null`; `findShared("\u0000")` and a 200-char code → `null` without querying.
  - `findShared` returns the user's `name` and dated parks, and no email (assert the returned object's keys are exactly `name, data`).
  - `validate.test.ts`: `cleanDisplayName("  Ada  ") === "Ada"`, `("   ") === null`, 41 chars → null, 40 → kept.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the signatures above.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: collection, share and profile storage`.

### Task 4: `/api/me` routes

**Files:**
- Create: `src/app/api/me/collection/route.ts` (GET), `src/app/api/me/collection/[slug]/route.ts` (PUT, DELETE), `src/app/api/me/collection/merge/route.ts` (POST), `src/app/api/me/share/route.ts` (GET, PATCH), `src/app/api/me/share/reset/route.ts` (POST), `src/app/api/me/profile/route.ts` (PATCH), `src/app/api/me/me.db.test.ts`

**Interfaces:**
- Consumes: Task 2 `getSessionUser`, Task 3 repos.
- Produces (all JSON, `Cache-Control: no-store`, 401 `{ error: "signed-out" }` without a session, 400 `{ error: "invalid" }` on bad input):
  - `GET /api/me/collection` → `CollectionData`
  - `PUT /api/me/collection/:slug` body `{ collectedAt: string }` → 204; unknown slug → 404
  - `DELETE /api/me/collection/:slug` → 204
  - `POST /api/me/collection/merge` body `{ parks: Record<string,{collectedAt:string}> }` (max 200 keys, else 400) → `CollectionData`
  - `GET /api/me/share` → `{ code, enabled }`; `PATCH` body `{ enabled: boolean }` → same; `POST /api/me/share/reset` → same
  - `PATCH /api/me/profile` body `{ name }` → `{ name }`; invalid → 400

- [ ] **Step 1: Failing tests:** each route returns 401 with no session; happy paths with `testUtils` headers; PUT unknown slug → 404; merge with 201 keys → 400; profile `"   "` → 400; a non-JSON body → 400 (never 500).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (all routes `export const dynamic = "force-dynamic"`). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: account API for collection, sharing and profile`.

### Task 5: `AccountStore`

**Files:**
- Create: `src/lib/collection/account-api.ts`, `src/lib/collection/account-store.ts`, `src/lib/collection/account-store.test.ts`

**Interfaces:**
- Produces:
  - `type AccountApi = { load(): Promise<CollectionData>; put(slug: string, collectedAt: string): Promise<void>; remove(slug: string): Promise<void>; merge(parks: CollectionData["parks"]): Promise<CollectionData> }`; `accountApi: AccountApi` (fetch-based; non-2xx throws).
  - `class AccountStore implements CollectionStore` — `constructor(userId: string, api: AccountApi, opts?: { storage?: Storage | null; onSaveError?: (slug: string) => void })`; `refresh(): Promise<void>`; `replace(data: CollectionData): void`; `static clearCache(userId: string, storage?: Storage | null): void`; `static cacheKey(userId: string): string` → `parks-collector:account:${userId}`.
  - `getServerSnapshot()` returns `EMPTY_COLLECTION`; the first `getSnapshot()` returns the cached copy (sanitized) or empty.

- [ ] **Step 1: Failing tests** (fake `AccountApi` with controllable promises):
  - paints the cached copy immediately, then `refresh()` replaces it and rewrites the cache.
  - `setCollected` updates the snapshot synchronously and calls `put` with the same ISO date.
  - a failed `put` rolls back that park and calls `onSaveError("zion")`.
  - **`serializes saves per park and rolls back only its own change`** (Review Focus 1): collect then un-collect `zion` while `put` is pending; `remove` is called only after `put` settles; if `put` then rejects, the final snapshot is still "not collected" and no extra call is made.
  - `refresh()` while a save is pending keeps the pending change on top of the server data.
  - unknown slugs are ignored (no API call).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (per-slug promise chain; snapshot reference changes only on data change). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: signed-in collection store with optimistic saves`.

### Task 6: Session-aware provider, merge and sign-out

**Files:**
- Create: `src/components/session-collection-provider.tsx`, `src/components/session-collection-provider.test.tsx`, `src/components/app-providers.tsx`, `src/components/ui/sonner.tsx` (via `npx shadcn@latest add sonner`)
- Modify: `src/app/layout.tsx` (use `AppProviders` around the existing tree), `src/lib/collection/context.tsx` (only if needed to accept a changing `store` prop; it already does via `provided`)

**Interfaces:**
- Consumes: `authClient.useSession`, `AccountStore`, `accountApi`, `LocalStorageStore`, `STORAGE_KEY`.
- Produces: `<SessionCollectionProvider>`; `useAccount(): { status: "loading" | "guest" | "signed-in"; user: { id: string; name: string; image: string | null; email: string } | null; signOut(): Promise<void>; refreshUser(): Promise<void> }`.

Behaviour: no session → guest `LocalStorageStore`. Session → `AccountStore` keyed by user id (new instance per id). If the guest store is non-empty, `merge` it; on success `replace()` the account store with the result and remove `parks-collector:v1`; on failure keep guest data and retry next load. Refresh on `window` focus. `signOut()` → `authClient.signOut()`, then `AccountStore.clearCache(id)`. Save errors show a sonner toast: "Couldn't save that change. Check your connection and try again."

- [ ] **Step 1: Failing tests** (mock `authClient.useSession` and `accountApi`):
  - guest: collecting writes `parks-collector:v1`.
  - signed in with guest parks: `merge` called once with them, guest key removed after success, kept after failure.
  - signed in with an empty guest collection: no merge call.
  - **`switching users never shows the previous user's cache`** (Review Focus 2): cache for A present; session becomes B → snapshot never contains A's parks.
  - sign-out removes `parks-collector:account:{id}` and shows an empty collection.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS, and the existing suite stays green.
- [ ] **Step 5: Commit** `feat: switch to the account collection on sign-in, merging guest parks`.

### Task 7: Header sign-in and account menu

**Files:**
- Create: `src/components/account/sign-in-button.tsx`, `src/components/account/account-menu.tsx`, `src/components/ui/avatar.tsx` (shadcn), `src/components/account/account-menu.test.tsx`
- Modify: `src/components/app-header.tsx`

**Interfaces:**
- Consumes: `useAccount`, `signInWithGoogle`.
- Produces: `<SignInButton variant?: "header" | "primary" | "link" label?: string />` (default label "Sign in"; calls `signInWithGoogle()`).

- [ ] **Step 1: Failing tests:** loading → neither button nor avatar (reserve the 44px slot, no layout shift); guest → button "Sign in"; signed in → button named "Account menu" showing the image (`alt=""`) or the first letter of the name; its menu has "Account" (link `/account`) and "Sign out". Existing More menu unchanged (`app-shell.test.tsx` still passes).
- [ ] **Step 2–4:** run (FAIL), implement next to the More button, run (PASS). Check 320px: wordmark still on one line (shrink the button to an icon-only "Sign in" below 380px if needed, with `aria-label="Sign in"`).
- [ ] **Step 5: Commit** `feat: sign in from the header`.

### Task 8: Nudges A (strip) and C (sheet)

**Files:**
- Create: `src/components/nudge/nudge-rules.ts`, `src/components/nudge/nudge-rules.test.ts`, `src/components/nudge/sign-up-strip.tsx`, `src/components/nudge/sign-up-sheet.tsx`, `src/components/nudge/nudge.test.tsx`
- Modify: `src/components/celebration/celebration-context.tsx` (add `onFinished?: (shown: CelebrationStep[]) => void` prop, called once when a session closes), `src/app/page.tsx` (strip between `HomeHero` and `HomeMap`), `src/app/collection/page.tsx` (strip under `CollectionHeading`), `src/components/app-providers.tsx`

**Interfaces:**
- Produces: `sheetToShow(timesShown: number, shown: CelebrationStep[]): { slug: string } | null` — `timesShown === 0` and a park step → that park; `timesShown === 1` and a milestone step with `id !== "first"` → the session's park; otherwise null. `timesShown >= 2` → null.

- [ ] **Step 1: Failing tests:**
  - rules: first celebration → shows; second celebration with only `first` milestone → null; with `ten` → shows; third time → null.
  - strip: renders only for guests with the exact copy; close hides it and sets sessionStorage; hidden on re-render in the same session.
  - sheet: after `onFinished` for a guest it opens with "Zion National Park is in your collection" (use the park's display name), "Continue with Google" calls `signInWithGoogle`, "Not now" closes and increments `parks-collector:nudge-sheet`; never opens for signed-in users.
- [ ] **Step 2–4:** FAIL → implement (sheet uses `Drawer` below `md`, `Dialog` above, like the share dialog) → PASS.
- [ ] **Step 5: Commit** `feat: sign-up nudges for guests`.

### Task 9: Live share links

**Files:**
- Create: `src/components/share/shared-collection-view.tsx`, `src/app/c/[code]/page.tsx`, `src/app/c/[code]/page.test.tsx`
- Modify: `src/app/share/page.tsx` (render `SharedCollectionView`), `src/components/share/shared-collection-provider.tsx` (accept `data?: CollectionData`, default `sharedCollection(slugs)`), `src/components/share/share-dialog.tsx` (signed-in branch), `src/components/share/share.test.tsx`

**Interfaces:**
- Consumes: `findShared`, `getShare`/`PATCH /api/me/share`, `useAccount`.
- Produces: `<SharedCollectionView title: string; data: CollectionData />` (heading, counts, progress, map, milestones, patches, "Start your own collection").

- [ ] **Step 1: Failing tests:**
  - `/share?c=…` output unchanged (existing tests pass untouched).
  - `/c/[code]` with a valid enabled code: title `shareTitle(name)`, parks shown, a completed state uses the earliest real date; metadata `robots.index === false`; Open Graph title/description match today's format.
  - unknown, disabled, `%00`, 200-char codes → heading "This collection isn't shared" and a "Go to the map" link; no throw (Review Focus 5).
  - a name containing `<script>` renders as text.
  - share dialog signed in: shows `${origin}/c/${code}`, Copy, preview link, no name field; when disabled shows "Sharing is off" and a "Turn on sharing" button that PATCHes `{ enabled: true }`. Signed-out dialog unchanged.
- [ ] **Step 2–4:** FAIL → implement (`/c/[code]` is `dynamic = "force-dynamic"`) → PASS.
- [ ] **Step 5: Commit** `feat: live share links`.

### Task 10: Account page

**Files:**
- Create: `src/app/account/page.tsx` (metadata title "Account", noindex), `src/components/account/account-view.tsx`, `src/components/account/account-view.test.tsx`, `src/components/ui/switch.tsx` (shadcn)

**Interfaces:**
- Consumes: `useAccount`, `/api/me/profile`, `/api/me/share*`, `authClient.deleteUser`.

Layout per the approved mockup: one column, `max-w-[560px]`, cards **Profile**, **Sharing**, **Signed in with Google**, **Danger zone**.

- [ ] **Step 1: Failing tests:**
  - guest → "Sign in to see your account" and a sign-in button.
  - Profile: Save disabled until changed; `"   "` shows "Enter a name (up to 40 characters)" and doesn't call the API; success calls `refreshUser()`.
  - Sharing: switch reflects `enabled`; Reset link asks for confirmation then shows the new link.
  - Delete: confirmation dialog text says it permanently removes the account and saved parks; confirm calls `deleteUser`, clears the cache, lands on `/`.
  - **`asks to sign in again when deletion needs a fresh session`** (Review Focus 4): `deleteUser` rejects with Better Auth's session-expired error → "Sign in again to delete your account" with a sign-in button (callback `/account`).
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat: account page`.

### Task 11: Privacy page

**Files:**
- Create: `src/app/privacy/page.tsx`, `src/app/privacy/page.test.tsx`
- Modify: `sign-up-sheet.tsx` and `account-view.tsx` (small "Privacy" link). The footer link comes in Task 12.

- [ ] **Step 1: Failing test:** page has heading "Privacy" and states what's stored (Google name, email and photo; collected parks; share code), that the display name and parks are visible to anyone with an enabled share link, and how to delete everything (Account → Delete account). the sheet and Account page link to `/privacy`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Mark the wording for the owner's review in the final summary.
- [ ] **Step 5: Commit** `feat: privacy page`.

### Task 12: Site footer

Owner's request (2026-12-10): a footer with the logo, some nav links and a copyright line, designed from Mobbin references. References: Going (deep green band with a light bottom strip), Steep and Quartz (logo column + short link columns), Dovetail (quiet bottom bar). [Going](https://mobbin.com/screens/67511d51-e3c2-4976-a450-163415f12ca8), [Steep](https://mobbin.com/sites/sections/5352176e-b2bd-46f1-b0f3-6de8bee4058b), [Quartz](https://mobbin.com/screens/1f84ca9d-0e77-485a-9f7d-3176be5d9e35).

**Files:**
- Create: `src/components/site-footer.tsx`, `src/components/site-footer.test.tsx`
- Modify: `src/app/layout.tsx` (render `<SiteFooter />` after `<main>`; move the phone tab-bar clearance `pb-24 md:pb-0` from `<main>` to the footer so the footer isn't hidden behind the tab bar), `src/components/app-shell.test.tsx` if it asserts main's classes

**Interfaces:**
- Consumes: `NAV_ITEMS`, `useAccount` (Task 6), `SignInButton` (Task 7, `variant="link"`), `ShareDialog` open state (reuse the More menu's pattern).
- Produces: `<SiteFooter />` (`<footer>` landmark, `aria-label` none needed).

Design (uses existing tokens only):
- Band: `bg-primary text-white` in light, `dark:bg-card dark:text-foreground` with `border-t border-border` in dark. Content in the same `max-w-[1320px] px-4 md:px-6` container as the header; `py-10 md:py-14`.
- Top row, `md:grid md:grid-cols-[1.4fr_1fr_1fr_1fr] gap-8`; stacked on phones:
  - Brand column: `/brand/mark.svg` (32px) + "NATIONAL PARKS COLLECTOR" in `font-display font-semibold tracking-[0.04em]`, then the tagline "Collect all 63 U.S. National Parks, one patch at a time." (`text-[15px] opacity-80`, max 32ch). The logo links to `/`.
  - **Explore**: the `NAV_ITEMS` links (Map, Collection), then "Share your collection" (button opening the share dialog).
  - **Your account**: guest → "Sign in" (SignInButton link variant); signed in → "Account" (`/account`) and "Sign out".
  - **About**: "Privacy" (`/privacy`), "Park info from NPS" (external `https://www.nps.gov`, `target="_blank" rel="noreferrer"`, with a small external-link icon).
  - Column headings: `text-[12px] font-semibold tracking-[0.12em] uppercase opacity-70`. Links: `text-[15px] min-h-11 md:min-h-8 flex items-center hover:underline underline-offset-4`, visible focus ring like the header's `focusRing`.
- Bottom strip below a `border-t border-white/15` (dark: `border-border`), `pt-6 mt-10`, `flex flex-col gap-2 md:flex-row md:justify-between text-[13px] opacity-75`:
  - Left: `© {currentYear} National Parks Collector` (year from `new Date().getFullYear()`, rendered on the server).
  - Right: "Not affiliated with the National Park Service."
- Hidden on nothing: shows on every page, including `/share`, `/c/*`, `/account`, `/privacy`.

- [ ] **Step 1: Failing tests** (`site-footer.test.tsx`): a `contentinfo` landmark; link "Map" → `/`, "Collection" → `/collection`, "Privacy" → `/privacy`; "Park info from NPS" has `href="https://www.nps.gov"` and `rel` containing `noreferrer`; guest shows "Sign in", signed-in shows "Account" and "Sign out"; the copyright text matches `/^© \d{4} National Parks Collector$/`; "Share your collection" opens the share dialog.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; check in the browser at 320, 375, 768 and 1440px, light and dark: no horizontal scroll, the footer clears the phone tab bar, contrast of white-on-`--primary` text at 80% opacity stays ≥ 4.5:1 (raise to 90% if not).
- [ ] **Step 5: Commit** `feat: site footer`.

### Task 13: Production wiring, e2e and docs

**Files:**
- Modify: `Dockerfile` (runner: `COPY --from=build /app/drizzle ./drizzle`), `scripts/start-standalone.mjs` (also copy `drizzle/` beside `server.js`), `docker-compose.prod.yml`, `playwright.config.ts`, `e2e/helpers.ts`, `docs/HANDOFF.md`, `docs/deployment.md` (local only, not committed), `README.md`
- Create: `e2e/account.spec.ts`

`docker-compose.prod.yml` per the spec's Deploy section: `db` (`postgres:16-alpine`, `container_name: national-parks-collector-db`, volume `national-parks-collector-pgdata`, `POSTGRES_DB/USER=parks`, `POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?}`, `pg_isready -U parks` healthcheck, `mem_limit: 256m`, network `internal` only); app gains `depends_on: db: condition: service_healthy`, networks `proxy` + `internal`, env `DATABASE_URL: postgres://parks:${POSTGRES_PASSWORD:?}@db:5432/parks`, `BETTER_AUTH_URL: https://nationalparkscollector.com`, `BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET:?}`, `GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID:?}`, `GOOGLE_CLIENT_SECRET: ${GOOGLE_CLIENT_SECRET:?}`; `networks.internal: { internal: true }`. `/api/health` stays a liveness check with no database probe (migrations already gate startup; a probe would restart-loop during brief DB blips).

- [ ] **Step 1: Failing e2e** `e2e/account.spec.ts` (webServer env: `E2E_AUTH=1`, `DATABASE_URL` = test DB, `BETTER_AUTH_URL` = base URL, dummy Google id/secret):
  - guest collects Zion → strip and sheet appear; Not now closes.
  - sign in via `POST /api/test/sign-in` → Zion merged (still collected after reload), guest key gone.
  - collect Arches signed in, new browser context signed in as same user → Arches and Zion shown.
  - open share dialog → `/c/{code}` shows the name and 2 parks; turning sharing off on `/account` → that URL shows "This collection isn't shared".
  - sign out → empty collection.
- [ ] **Step 2: Run** `npm run test:e2e -- account` → FAIL. **Step 3: Implement** the wiring. **Step 4: Run** full `npm run test:e2e` → PASS (desktop, mobile, WebKit-tagged).
- [ ] **Step 5: Verify the image locally:** `docker build --target runner -t npc:test .` then run it on the dev network with dev DB env; `curl /api/health` → `{"status":"ok"}`, and `psql` shows the migrations table.
- [ ] **Step 6: Docs.** HANDOFF: status, decisions, deviations (footer added at the owner's request; health check without DB probe; `npm test` now needs the dev DB), backlog (redirect `parks.bakadev.cloud`). Local `docs/deployment.md`: replace "nothing to back up", add the nightly `pg_dump` cron (`docker exec national-parks-collector-db pg_dump -U parks parks | gzip > backups/parks-$(date +%F).sql.gz`, then `find backups -name '*.sql.gz' -mtime +14 -delete`) and the release order from the spec.
- [ ] **Step 7: Commit** `feat: ship Postgres and sign-in to production` (do not push; the owner pushes after copying the compose file).
