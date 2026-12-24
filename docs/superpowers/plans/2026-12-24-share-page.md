# Share Page Implementation Plan (release 1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the share dialog with a `/share` page where people choose what to show off, see exactly what will be sent, and send it.

**Architecture:** A pure module describes a share (feature, style, words, link). One server-side picture maker turns that into a JPEG and serves the link card, the preview and the downloads, so they cannot differ. The server hands recipients a small purpose-built view instead of the collection record. The setup page is client components on top of those.

**Tech Stack:** Next.js 16.4 App Router (`next/og`), React 19, Tailwind 4, Base UI/shadcn, sharp, Drizzle + Postgres, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-share-page-and-visits-design.md` (Phase 1 only, plus "Rules that always hold").
**Look:** `design/generated/share-mockup/index.html` (local-only; open it in a browser).

## Global Constraints

- Node 24 (`nvm use`). DB tests need `docker compose up -d db` (host port 5434).
- The gate before every commit: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.
- Work on `feat/share-page`. Do not push: a push to `main` deploys.
- Nothing about visits or notes appears in this release.
- The wishlist, a hidden name and any real `collectedAt` never reach a recipient, in page, data, picture, link or words.
- `/c/{code}` and `/share?c=…&n=…` links already sent keep working.
- Opening, choosing, previewing and downloading never turn sharing on.
- A patch is always drawn 100:120. No container stretches it.
- Pictures: JPEG; card 1200×630, square 1080×1080, tall 1080×1920; light palette always. Drawing one never makes a network request.
- At most two pictures are drawn at once.
- Interface text uses curly apostrophes (’). Copy in quotes in the spec is exact.
- Touch targets are at least 44px. Every state is reachable by keyboard and named for screen readers.

## Review Focus

1. Sharing is turned off in one tab, then Copy is pressed in another that still says on or never used: it must stay off, and the page must say so (Tasks 2 and 5).
2. The browser blocks the clipboard: the link field is focused for copying by hand, and the link must work once copied (Task 5).
3. A name with emoji or a script our fonts lack: the picture is drawn without the name and nothing is fetched (Task 3).
4. The featured park is un-collected after the link was sent: the general card, with no hint of what was there (Tasks 1 and 4).
5. Quick taps through features and styles: the last choice wins, and the server queues rather than running out of memory (Tasks 3 and 5).

## Files

| File | Responsibility |
|---|---|
| `src/lib/share-card.ts` | Feature and style: parsing, validity, words, link endings |
| `src/server/share-repo.ts` | Share record, its three states, and the recipient's view |
| `scripts/build-share-art.ts` → `generated/share-art/` (gitignored) | Finished patches and badges as PNG |
| `src/server/share-picture/` | `render.tsx` (layouts), `art.ts` (loads art, map, state shapes), `index.ts` (cache, queue, fallback) |
| `src/app/c/[code]/image/`, `src/app/share/image/`, `src/app/api/me/share/image/`, `src/app/api/share/preview/` | The four picture addresses |
| `src/components/share/setup/` | The setup page's parts |

---

### Task 1: Describing a share

**Files:** Create `src/lib/share-card.ts`, `src/lib/share-card.test.ts`. Modify `src/lib/share.ts`, `src/lib/share.test.ts`.

**Interfaces — produces:**

```ts
export type Feature =
  | { kind: "all" }
  | { kind: "park"; slug: string }
  | { kind: "badge"; id: MilestoneId }
  | { kind: "state"; code: string };
export type CardStyle = "art" | "map" | "green";
export type CardSize = "card" | "square" | "tall";
export const CARD_SIZES: Record<CardSize, { width: number; height: number }>;
export function parseFeature(f: string | null | undefined): Feature;      // unknown → { kind: "all" }
export function parseStyle(s: string | null | undefined): CardStyle;      // unknown → "art"
export function featureParam(f: Feature): string | null;                  // null for "all"
export function earnedFeature(f: Feature, parks: readonly string[]): Feature; // not earned → { kind: "all" }
export function shareEnding(f: Feature, s: CardStyle): string;            // "" or "?f=…&s=…"
export function cardWords(f: Feature, name: string | null, parks: readonly string[]): { title: string; description: string };
// share.ts
export function orderedCollection(slugs: readonly string[]): CollectionData; // made-up dates that keep the given order
```

- [ ] **Step 1: Write failing tests**

```ts
expect(parseFeature("park-zion")).toEqual({ kind: "park", slug: "zion" });
expect(parseFeature("badge-ak")).toEqual({ kind: "badge", id: "ak" });
expect(parseFeature("state-ak")).toEqual({ kind: "state", code: "AK" });
for (const bad of [null, "", "zion", "park-narnia", "badge-x", "state-zz", "park-", "PARK-zion"])
  expect(parseFeature(bad)).toEqual({ kind: "all" });
expect(earnedFeature({ kind: "park", slug: "zion" }, ["arches"])).toEqual({ kind: "all" });
expect(earnedFeature({ kind: "state", code: "UT" }, UTAH)).toEqual({ kind: "state", code: "UT" });
expect(earnedFeature({ kind: "badge", id: "m5" }, UTAH.slice(1))).toEqual({ kind: "all" });
expect(shareEnding({ kind: "all" }, "art")).toBe("");
expect(shareEnding({ kind: "all" }, "map")).toBe("?s=map");
expect(shareEnding({ kind: "state", code: "UT" }, "green")).toBe("?f=state-ut&s=green");
expect(cardWords({ kind: "park", slug: "zion" }, "Sam", UTAH)).toEqual({ title: "Zion, collected by Sam", description: "5 of 63 national parks" });
expect(cardWords({ kind: "badge", id: "m5" }, null, UTAH).title).toBe("Mighty 5, earned");
expect(cardWords({ kind: "state", code: "UT" }, "Sam", UTAH).title).toBe("Utah complete, by Sam");
expect(cardWords({ kind: "state", code: "UT" }, null, UTAH).title).toBe("Utah complete");
expect(cardWords({ kind: "all" }, null, UTAH).title).toBe("A national parks collection");
// orderedCollection keeps order and never uses a real date
const d = orderedCollection(["zion", "arches"]).parks;
expect(Date.parse(d.zion.collectedAt)).toBeLessThan(Date.parse(d.arches.collectedAt));
expect(d.zion.collectedAt.startsWith("2000-01-01")).toBe(true);
```

- [ ] **Step 2:** Run `npx vitest run src/lib/share-card.test.ts src/lib/share.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. Reuse `completedStates`, `milestoneProgress`, `shareTitle`. `sharedCollection` becomes "sort A–Z, then `orderedCollection`"; its existing tests stay unchanged.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Gate, then commit `feat(share): describe what a share shows off`.

### Task 2: The share record and what recipients receive

**Files:** Modify `src/server/db/schema.ts`, `src/server/share-repo.ts`, `src/app/api/me/share/route.ts`, `src/app/c/[code]/page.tsx`, `src/components/share/{shared-collection-view,shared-collection-provider,use-live-share,share-dialog}.tsx`, `src/components/account/account-view.tsx` and their tests, `src/server/repos.db.test.ts`, `src/app/api/me/me.db.test.ts`. Create the migration in `drizzle/`.

**Interfaces — consumes:** `orderedCollection`. **Produces:**

```ts
export type ShareState = "new" | "on" | "off";
export type ShareShow = { name: boolean; map: boolean; milestones: boolean };
export type Share = { code: string; state: ShareState; show: ShareShow };
getShare(userId): Promise<Share>                      // creates a "new" row; never on
setShareEnabled(userId, enabled: boolean): Promise<Share>
startSharing(userId): Promise<Share>                  // new → on; on and off are left alone
setShareShow(userId, show: Partial<ShareShow>): Promise<Share>
resetShare(userId): Promise<Share>                    // new code; state and show kept
export type SharedView = { name: string | null; parks: string[]; show: { map: boolean; milestones: boolean } };
findShared(code): Promise<SharedView | null>          // parks oldest first; name null when hidden; null unless "on"
```

`PATCH /api/me/share` takes exactly one of `{ enabled: boolean }`, `{ use: true }` or `{ show: {…} }`; anything else is 400. All answer with `Share`.

- [ ] **Step 1: Write failing DB tests**
  - `getShare` on a new user gives `state: "new"`, `show` all true, and `findShared(code)` is null.
  - `startSharing` moves new → on; after `setShareEnabled(false)` it answers `off` and `findShared` stays null.
  - `resetShare` keeps `off` and `show`, changes the code, and the old code finds nothing.
  - `findShared` with `show.name` false gives `name: null`; `Object.keys(view).sort()` equals `["name", "parks", "show"]`; `parks` is in collected order, ties broken by slug.
  - PATCH: each valid body works; `{}`, `{ enabled: true, use: true }`, `{ show: { wishlist: true } }` and `{ show: { name: "no" } }` are 400.
  - Migration: insert a `share_link` row as it was before (using the pre-migration SQL), migrate, and an enabled row reads `on`, a disabled one `off`.
- [ ] **Step 2:** Write failing page tests in `src/app/c/[code]/page.test.tsx`. Replace "with the real dates". Give a park `collectedAt: "2019-07-04T09:41:07.123Z"` and assert the rendered HTML **and the props passed to client components** (`JSON.stringify` of the view element's props) contain neither `2019-07-04` nor, with the name hidden, the name. With map or milestones hidden, that section is absent; patches remain.
- [ ] **Step 3:** Run `npx vitest run src/server src/app`. Expected: FAIL on the new cases.
- [ ] **Step 4:** Implement. Schema: `enabled` default false; `used`, `show_name`, `show_map`, `show_milestones`, the last three default true, `used` default false. Run `npm run db:generate`, then add `UPDATE "share_link" SET "used" = true;` to the end of that migration after a `--> statement-breakpoint`. `state` is `enabled ? "on" : used ? "off" : "new"`. `SharedCollectionView` takes `{ title, parks, show }` and builds its data with `orderedCollection`; its heading ids come from `useId`.
- [ ] **Step 5:** Keep today's dialog and account card working on the new shape until Tasks 5 to 7 replace them: treat `state !== "on"` as off.
- [ ] **Step 6:** In a view-only collection no made-up date may show. Add a test that a shared park card and the patches contain no "2000" and no "Collected ·" date, and fix whatever fails.
- [ ] **Step 7:** Run the same command, then the gate. Commit `feat(share): links start off, and shared pages no longer send collected times`.

### Task 3: The picture maker

**Files:** Create `scripts/build-share-art.ts`, `src/server/share-picture/{art.ts,render.tsx,index.ts}`, tests beside them, `assets/fonts/` (Oswald 600 and 700, Inter 500; latin and latin-ext; plus the two OFL texts). Modify `package.json`, `.gitignore`, `next.config.ts`, `eslint.config.mjs` if it lints `generated/`.

**Interfaces — consumes:** Task 1's types, `letterName`, `stateFills`, `MAP`. **Produces:**

```ts
export type CardInput = { parks: readonly string[]; /* oldest first */ ordered: boolean; name: string | null; feature: Feature; style: CardStyle; size: CardSize };
export function cardKey(input: CardInput): string;              // short hash of everything that affects the picture
export async function shareCard(input: CardInput): Promise<Buffer>; // JPEG; never throws: falls back to public/brand/share-card.jpg
export class BusyError extends Error {}                         // the one thing it may throw: the queue is full
```

- [ ] **Step 1:** Look up `ImageResponse` and `outputFileTracingIncludes` for Next 16.4 in Context7. Move `sharp` to `dependencies`. Get the fonts from `@fontsource/oswald` and `@fontsource/inter` (WOFF, not WOFF2) and copy the needed files; don't keep the packages.
- [ ] **Step 2: Write failing tests** (node environment)
  - Every size returns a JPEG of exactly that size (read back with `sharp().metadata()`), under 600 KB, for walls of 1, 2, 5, 12, 20 and 63 parks.
  - With `globalThis.fetch` replaced by a function that throws, names `"Sam"`, `"Zoë Łukasz"`, `"سام"` and `"Sam 🏔️"` all return a picture. The last two equal, byte for byte, the picture with `name: null`.
  - An unearned feature equals the `all` picture.
  - With 22 different calls at once, never more than two draws are running (inject the draw function) and all finish; the 23rd throws `BusyError`; a repeated input is drawn once.
  - A draw that throws gives the fallback card and is not cached.
  - Built patches are 100:120 with transparent corners and an opaque centre, for `zion` and `black-canyon-of-the-gunnison`.
- [ ] **Step 3:** Run `npx vitest run src/server/share-picture`. Expected: FAIL.
- [ ] **Step 4: Implement the art script.** For all 63 parks: the art, name band and lettering from `patch.tsx`'s geometry, drawn with `ImageResponse`, then cut to the shield with a `sharp` `dest-in` mask, because `clip-path` doesn't clip nested parts there. Write 280px and 580px wide palette PNGs, and badges at 420px. Skip files newer than their source and the script. Run it from `prebuild`, `predev` and `pretest`, after `build-art-index.ts`. `npx vitest` skips `pretest`, so run the script once by hand before Step 6.
- [ ] **Step 5: Implement the maker.**
  - Layouts follow the mockup's `.im` rules, in its three styles and sizes. For `ordered: false` the wall is A–Z; otherwise newest first.
  - Wall columns by count (card / square / tall): 1–2 parks: 1 row of large patches; 3–6: 3 / 3 / 2; 7–12: 4 / 4 / 3; 13+: 5 / 5 / 4, cut at the edges.
  - The map is an SVG from `MAP` rasterised by `sharp`, with Alaska, Hawaii and the island insets, and a dot for every collected park.
  - State art is cut from the park `stateFills` picks, at request time; a state with no art there is a solid map-green shape with the star.
  - Cache: 40 pictures, least recently used out first. Queue: 2 running, 20 waiting.
  - `outputFileTracingIncludes` adds `generated/share-art/**`, `assets/fonts/**` and `public/brand/share-card.jpg` for the picture routes.
- [ ] **Step 6:** Run the tests. Expected: PASS. Then write a contact sheet of every style × feature × size, the wall counts, a 40-character name, "Black Canyon of the Gunnison" and "Beyond the Lower 48" to the scratchpad, and **look at it** beside the mockup. Fix anything clipped, overlapping or stretched.
- [ ] **Step 7:** Gate, then commit `feat(share): draw share pictures on the server`.

### Task 4: Picture addresses, link cards and crawlers

**Files:** Create the four routes in the Files table, with tests. Modify `src/lib/site.ts`, `src/app/c/[code]/page.tsx`, `src/app/share/page.tsx`, `src/app/robots.ts`, their tests.

**Interfaces — consumes:** `shareCard`, `cardKey`, `findShared`, `parseFeature`, `parseStyle`, `cardWords`. **Produces:**

| Address | Who | Answer |
|---|---|---|
| `GET /c/{code}/image?f&s&v` | anyone, while on | card size; 404 when not on; `Cache-Control: no-store` |
| `GET /share/image?c&n` | anyone | card size, `art` style; 404 for an unreadable `c` |
| `GET /api/me/share/image?f&s&size&n&k&download` | the owner, any state | any size; `private, max-age=300`; 409 when `n` (how many parks the browser has) differs from the stored count; `download=1` adds a filename such as `zion-national-parks.jpg` |
| `POST /api/share/preview` `{ parks, name }` | guests | card size; `no-store`; refuses cross-site, over 4 KB, unknown parks or none (400) |

All send `X-Robots-Tag: noindex`; `BusyError` is 503 with `Retry-After: 1`. `v` is `cardKey` and `k` any changing value; both exist only to change the address. `socialMeta(title, description, image?)` gains an optional image.

- [ ] **Step 1: Write failing tests**
  - Each row of the table, including: turning sharing off makes the next image request 404; the name is absent from the drawn input when hidden (spy on `shareCard`); the wishlist never appears in its input.
  - `/c/{code}?f=park-zion&s=map` metadata: title "Zion, collected by Sam", `og:image` contains `/image?f=park-zion&s=map&v=`. After un-collecting Zion the metadata equals plain `/c/{code}?s=map`, so nothing shows a feature was asked for.
  - The page body is the same with and without `f` and `s`.
  - The guest preview route neither logs nor stores: no database call, and `console` untouched.
  - `robots()`: `*` disallows `/`; each named fetcher allows only `/c/`, `/share` and `/share/image`, and disallows `/`.
- [ ] **Step 2:** Run `npx vitest run src/app src/lib/site.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Check every fetcher name in the spec against its owner's documentation and keep a link to each in a comment. Leave out any that can't be confirmed, and log it. Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Then build, start the standalone server, and fetch one picture from each address to prove fonts and art are in the standalone output.
- [ ] **Step 5:** Gate, then commit `feat(share): link cards show what was shared`.

### Task 5: The setup page, signed in

**Files:** Create `src/components/share/setup/{share-setup,preview-pane,feature-picker,style-picker,page-switches,link-controls}.tsx`, `use-card-picture.ts`, `share-setup.test.tsx`. Modify `src/app/share/page.tsx`, `src/components/share/use-live-share.ts`.

**Interfaces — consumes:** the API above, `useAccount`, `useCollection`, `SharedCollectionView`. **Produces:** `<ShareSetup initialFeature={Feature} />`; `useLiveShare()` returning `{ share, failed, busy, retry, setEnabled, use, setShow, reset }`; `useCardPicture(request): { src: string | null; failed: boolean; retry(): void }`.

- [ ] **Step 1: Write failing tests**
  - `/share` without `c` renders the setup page; `/share?c=nope` still says "This link doesn’t work"; `/share?f=park-zion` opens with Zion chosen, and an uncollected one opens on Everything.
  - Loading, choosing a feature and style, all three preview tabs and Download send no PATCH.
  - Copy in `new`: `writeText` gets `{origin}/c/{code}?f=…&s=…` synchronously in the click, and one `{ use: true }` PATCH goes out. If the PATCH fails: "Link copied, but sharing didn’t turn on" and a retry.
  - Copy when the server answers `off`: the page changes to the off state and says "Sharing is off. Nobody can open your link."
  - Clipboard rejected: the link field gets focus and the `{ use: true }` PATCH still goes out.
  - Share: `navigator.share` gets the title and URL; a rejection (cancelled) leaves the state on and shows no error. Without `navigator.share` the button is absent and Copy is the main button.
  - `off`: Copy and Share are replaced by "Turn on sharing". The switch asks before turning off and Reset asks first, with the spec's exact wording; Cancel changes nothing.
  - A failed switch save goes back and announces it. Two quick taps on one switch end on the last value.
  - A kind with nothing earned is disabled with its reason. Strips are newest first.
  - Choosing A then B: a late picture for A never replaces B. A 409 or 503 is retried up to six times, 500 ms apart, then shows a retry button.
- [ ] **Step 2:** Run `npx vitest run src/components/share`. Expected: FAIL.
- [ ] **Step 3:** Implement from the mockup. Details it doesn't settle:
  - "Your page" shows the real `SharedCollectionView`, `inert`, inside a focusable scrolling box. On desktop it is drawn 1040px wide and scaled to fit with CSS `zoom`; on phones at its own width. A sentence above says what it contains ("Friends see your name, map, 3 milestones and 23 patches"), because `inert` hides it from screen readers.
  - Tabs, choices and switches use the existing Base UI/shadcn parts with real roles. Show off and Picture style are radio groups.
  - The pinned phone buttons sit above the tab bar and its safe area, and the page leaves room so nothing hides beneath them.
  - Each picture has alt text from `cardWords`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Look at it in the browser at 390, 768 and 1280px, light and dark, beside the mockup. Check patches measure 100:120 with `getBoundingClientRect`.
- [ ] **Step 6:** Gate, then commit `feat(share): share page for signed-in people`.

### Task 6: Guests and empty collections

**Files:** Create `src/components/share/setup/guest-setup.tsx`, `share-prompt.tsx`. Modify `share-setup.tsx`, its tests, `use-card-picture.ts`.

- [ ] **Step 1: Write failing tests**
  - A guest sees name, both previews, Copy and Share; "A snapshot of today. Parks you add later need a new link."; and Copy gives `sharePath(parks, name)`.
  - The preview is a POST whose URL contains neither the parks nor the name. Typing sends one request, 600 ms after the last key. The remembered name still uses `SHARE_NAME_KEY`.
  - Park, Badge, State and Image are buttons named with "sign up to use", and open the sign-up prompt.
  - `/share?f=park-zion` as a guest shows Everything.
  - Nothing collected: "Nothing to share yet" and a link to the map, and no picture request. Signed in, empty and sharing on: the switch is there too.
  - While the session is loading: held space, no guest flash, no request.
- [ ] **Step 2:** Run `npx vitest run src/components/share`. Expected: FAIL.
- [ ] **Step 3:** Implement. The prompt is `SignUpFrame` with the same Google handler the wishlist prompt uses, so the parks merge at sign-up as today.
- [ ] **Step 4:** Run the tests, look at it at 390 and 1280px, gate, and commit `feat(share): share page for guests`.

### Task 7: Every way in

**Files:** Modify `src/components/{nav-items.ts,app-header.tsx,mobile-tab-bar.tsx,site-footer-client.tsx}`, `src/components/collection/collection-heading.tsx`, `src/components/celebration/*`, `src/components/account/account-view.tsx`, their tests. Delete `src/components/share/share-dialog.tsx` once `SHARE_NAME_KEY` has moved to `src/lib/share.ts`.

- [ ] **Step 1: Write failing tests**
  - Header and tab bar list Map, Collection, Share. Share is current on `/share` without `c`, and nothing is current on a guest's shared page.
  - The More menu has no share item. The footer and collection Share are links to `/share`.
  - Each celebration step has Share linking to `/share?f=park-zion`, `badge-m5` or `state-ut`; choosing it closes the whole celebration and does not open the sign-up nudge. Enter still advances.
  - The account card shows the three states with the same words and confirmations as the share page, and links to `/share`.
- [ ] **Step 2:** Run `npx vitest run src/components`. Expected: FAIL.
- [ ] **Step 3:** Implement. Move the switch, reset and confirmations into one shared component used by both pages, so they can't drift.
- [ ] **Step 4:** Run the tests and `git grep -n "ShareDialog"`. Expected: PASS, and no matches in `src/`.
- [ ] **Step 5:** Gate, then commit `feat(share): share from the nav, celebrations and account`.

### Task 8: Privacy, end to end, and handoff

**Files:** Modify `src/app/privacy/page.tsx` and its test, `e2e/{share,account,wishlist}.spec.ts`, `docs/HANDOFF.md`, `CLAUDE.md` if a command changed.

- [ ] **Step 1: Privacy page, test first.** "Without an account" says: opening Share sends the collected parks and any typed name to our server to draw the preview; they aren't stored or logged; a guest link holds them itself. "Who can see it" says: what the page, link card and pictures show, what each switch hides, and that message apps fetch and may keep the card. The date changes.
- [ ] **Step 2: Extend e2e** in all three browser projects
  - Guest: collect, Share tab, name, copy, open the link in a fresh context.
  - Signed in: `/share` leaves `/c/{code}` closed; Copy opens it; the shared page's response text has no `collectedAt` year and no wishlist; hide the name and it is gone from the response; turn off and both page and picture are closed; turn on and the same link works.
  - A celebration's Share opens with that park chosen.
  - The old `UTAH_LINK` still opens.
  - Every patch on `/share` and the shared page measures 100:120 within 1%.
  - Fix the existing specs that relied on the dialog, on `/share` being a broken link, or on links starting on.
- [ ] **Step 3:** Run `npm run test:e2e` against its own keyless build. Expected: PASS.
- [ ] **Step 4: Measure in the real image.** Build the production Docker image, run it with `--memory=512m`, and request 20 different wall pictures at once, card and tall. Record peak memory and the slowest time in `docs/HANDOFF.md`. If memory passes 400 MB or the container restarts, draw one at a time and measure again.
- [ ] **Step 5:** Update `docs/HANDOFF.md`: status, decisions, deviations, and remove "Generated share images per collection" from the Backlog. Add releases 2 and 3 as next.
- [ ] **Step 6:** Gate, then commit `feat(share): privacy copy, e2e and handoff`.

## After the build

A whole-branch review, then the owner's word before merging and pushing. After release the owner pastes a real link into iMessage and one other app.
