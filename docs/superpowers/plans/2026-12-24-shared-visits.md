# Visits on the Shared Page Implementation Plan (release 3 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let signed-in people choose to show visit counts and dates, and individual notes, on their shared page, with everything private until they do.

**Architecture:** Two stored choices, both false by default: one per link (`show_visits`) and one per visit (`public`). One pure function, `sharedVisits`, turns private visits into the small type a recipient may have. The server uses it for the live page and the setup page uses it for the preview, so the two can't differ and nothing else can travel.

**Tech Stack:** Next.js 16.4 App Router, React 19, Tailwind 4, Base UI/shadcn, Drizzle + Postgres, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-share-page-and-visits-design.md` ("Phase 3", plus "Rules that always hold").
**Look:** `design/generated/share-mockup/` (local-only): the "On your page" rows, the friends' page and the visits panel.

## Global Constraints

- Node 24 (`nvm use`). DB tests need `docker compose up -d db` (host port 5434).
- The gate before every commit: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.
- Work on `feat/shared-visits`. Do not push: a push to `main` deploys.
- Off by default: visit counts and dates, and every note. There is no "share all notes".
- "Shared dates show month and year at most." Private notes, exact days, visit ids and saved times never reach a recipient: not in the page, its data, the picture, the link or the words.
- With the visits switch off, neither counts nor dates are sent. Public notes still show, without dates.
- Pictures, titles and descriptions never include visits or notes. `cardKey` and `cardWords` don't change.
- Notes are plain text: never links or formatting. Line breaks are kept.
- Guest links (`/share?c=…`) never carry visits. The wishlist is never shared.
- Database errors quote what was being saved: every visit write stays inside `withoutDetails`.
- Curly apostrophes. Touch targets at least 44px. Everything works by keyboard, with a screen reader, in light and dark, at 390px and 1440px. A patch is always drawn 100:120.

## Calls made here (the spec leaves them open)

- **Cards go A–Z by park.** Ordering by date would hint at dates that are switched off.
- **A note made private elsewhere stays private.** Saving an edit from an out-of-date tab sends "keep", not "public", so it can't publish the note again. Only turning the switch on publishes.
- **Turning a note's switch on in the list saves the whole visit as shown there**, so what goes public is the text the person was looking at.
- **A tab opened before this release** sends no `public`; that saves as private, which is what its form says.

## Review Focus

1. A note is made private on a phone, then an old laptop tab saves an edit to it: it stays private (Task 1).
2. Visits haven't loaded, or failed to, when the preview opens: it says so instead of showing a page with no visits (Task 4).
3. A public note's text is cleared, then written again later: the new text is private (Tasks 1 and 3).
4. The visits switch is changed on the share page, then a visit is added without a reload: the form already says what is shared (Task 4).
5. A public note holds markup, a web address, one 500-character word, or right-to-left text: shown as plain text, inside its card (Task 2).

## Files

| File | Responsibility |
|---|---|
| `src/server/db/schema.ts`, `drizzle/0006_*.sql` | `share_link.show_visits`, `visit.public` |
| `src/lib/visits.ts` | `public` on a visit; reading it from untrusted input |
| `src/lib/shared-visits.ts` (new) | What a recipient may have, and its words |
| `src/server/visit-repo.ts`, `share-repo.ts` | Saving the choices; `findShared` gains visits |
| `src/components/share/shared-visits.tsx` (new) | The Visits section on a shared page |
| `src/components/visits/note-switch.tsx` (new) | The eye or lock switch, used in the list and the form |
| `src/components/share/setup/public-notes.tsx` (new) | How many notes are public, and links to them |

---

### Task 1: Store the choices

**Files:** Modify `src/server/db/schema.ts`, `src/lib/visits.ts`, `src/server/visit-repo.ts`, `src/lib/share.ts`, `src/server/share-repo.ts`, `src/app/api/me/share/route.ts`, `src/app/api/me/visits/route.ts`, `src/components/visits/visit-draft.ts`. Create the migration with `npm run db:generate`. Test: `src/lib/visits.test.ts`, `src/app/api/me/visits/visits.db.test.ts`, `src/server/repos.db.test.ts`, `src/server/db/schema.db.test.ts`.

**Produces:**

```ts
// visits.ts
export type Visit = VisitDate & { id: string; note: string; public: boolean };
/** "keep" leaves the choice as the server has it. */
export type VisitInput = VisitDate & { note: string; public: boolean | "keep" };
// share.ts
export type ShareShow = { name: boolean; map: boolean; milestones: boolean; visits: boolean };
// GET /api/me/visits → { visits: Record<string, Visit[]>, shown: boolean }   shown = show_visits
// share-repo.ts
export async function showsVisits(userId: string): Promise<boolean>; // false when there is no link; never creates one
```

- [ ] **Step 1: Failing unit tests** in `visits.test.ts`, for `parseVisit`:

```ts
const base = { year: 2022, note: "Gold" };
expect(parseVisit(base, TODAY)?.public).toBe(false);                       // an older tab
expect(parseVisit({ ...base, public: true }, TODAY)?.public).toBe(true);
expect(parseVisit({ ...base, public: "keep" }, TODAY)?.public).toBe("keep");
expect(parseVisit({ ...base, note: "  ", public: true }, TODAY)?.public).toBe(false);
expect(parseVisit({ ...base, note: "", public: "keep" }, TODAY)?.public).toBe(false);
expect(parseVisit({ ...base, public: "yes" }, TODAY)).toBeNull();
```

- [ ] **Step 2: Failing database tests:**
  - A row inserted without them has `visit.public === false` and `share_link.show_visits === false`.
  - "keeps a note private when an older copy of it is saved": add with `public: true`; PUT `public: false`; PUT a new date with `public: "keep"` → `public` is `false`. The same with the middle step left out → `true`.
  - "clearing a public note makes the next one private": public note; PUT `note: ""`, `public: "keep"`; PUT `note: "New"`, `public: "keep"` → `false`.
  - POST with `public: "keep"` saves `false`.
  - PATCH `/api/me/share` `{ show: { visits: true } }` answers `show.visits === true`, changes no other choice, and leaves `state` as `"new"`.
  - GET visits answers `shown: false` for a person with no link and creates no `share_link` row; `true` after the PATCH.
- [ ] **Step 3: Run** `npm test`. Expected: the new tests fail; existing `show` expectations fail too once the type changes (update `ALL_SHOWN` to include `visits: false`).
- [ ] **Step 4: Implement.** `updateVisit` leaves the `public` column out of `.set()` for `"keep"`, so the database keeps its own value. `addVisit` treats `"keep"` as `false`. Until Task 3 adds the switch, `draftInput` in `src/components/visits/visit-draft.ts` returns `public: "keep"`, so this task builds on its own.
- [ ] **Step 5: Run the gate.** Expected: green. `drizzle/0006_*.sql` holds two `ADD COLUMN … DEFAULT false NOT NULL` and nothing else.
- [ ] **Step 6: Commit** `feat(share): store what visits and notes may be shown`

### Task 2: What a recipient gets, and sees

**Files:** Create `src/lib/shared-visits.ts`, `src/lib/shared-visits.test.ts`, `src/components/share/shared-visits.tsx`. Modify `src/server/share-repo.ts`, `src/components/share/shared-collection-view.tsx`, `src/app/c/[code]/page.tsx`. Test: `src/components/share/share.test.tsx`, `src/app/c/[code]/page.test.tsx`, `src/server/repos.db.test.ts`, `visits.db.test.ts`.

**Consumes:** `Visit`, `visitDateLabel`, `visitCount` (Task 1). **Produces:**

```ts
export type SharedParkVisits = {
  slug: string;
  /** "3 visits, first in 2014", or null while counts and dates are off. */
  summary: string | null;
  /** Newest first. `date` is "October 2022" or "2017", or null while they are off. */
  notes: { text: string; date: string | null }[];
};
export function sharedVisits(visits: Record<string, readonly Visit[]>, showDates: boolean): SharedParkVisits[];
// share-repo.ts: SharedView gains `visits: SharedParkVisits[]`; its `show` stays { map, milestones }
// SharedCollectionView gains `visits?: readonly SharedParkVisits[]`, default none
```

- [ ] **Step 1: Failing tests** for `sharedVisits`, from Zion (2022-10-14 public "Gold", 2019-04 private "PRIVATE-7Q", 2014-06-21 no note), Acadia (2021-09-03 public "Sunrise"), Yosemite (2017, no note):

```ts
expect(sharedVisits(VISITS, true)).toEqual([
  { slug: "acadia", summary: "1 visit, in 2021", notes: [{ text: "Sunrise", date: "September 2021" }] },
  { slug: "yosemite", summary: "1 visit, in 2017", notes: [] },
  { slug: "zion", summary: "3 visits, first in 2014", notes: [{ text: "Gold", date: "October 2022" }] },
]);
expect(sharedVisits(VISITS, false)).toEqual([
  { slug: "acadia", summary: null, notes: [{ text: "Sunrise", date: null }] },
  { slug: "zion", summary: null, notes: [{ text: "Gold", date: null }] },
]);
```

  Also: a visit marked public with an empty note gives no note; a park the site doesn't know is left out.

- [ ] **Step 2: Failing server test**, replacing "is in neither the collection nor anything a recipient gets". Plant a private note `PRIVATE-NOTE-7Q`, a public note `PUBLIC-NOTE-3K` on 1987-06-05, and keep the visit ids. In `JSON.stringify(await findShared(code))`:
  - both choices as they start, every note private: no `visits` entries, no `1987`;
  - public note, switch off: has `PUBLIC-NOTE-3K`; has none of `1987`, `June`, `PRIVATE-NOTE-7Q`, any id;
  - switch on: has `June 1987`; has none of `June 5`, `PRIVATE-NOTE-7Q`, any id, `"day"`.

  `getCollection` still holds none of it in any case.
- [ ] **Step 3: Failing page tests:** a region "Visits" sits between "Milestones earned" and "Patches"; there is none when `visits` is empty; the card for Zion has its heading, summary, and the note with its date; a note of `<b>hi</b> https://example.com` shows as that exact text with no `b` or extra link inside the region; each note has `dir="auto"`; the guest page never renders the region; `generateMetadata` output is identical with and without visits.
- [ ] **Step 4: Run** the four test files. Expected: FAIL.
- [ ] **Step 5: Implement.** `findShared` calls `sharedVisits(await listVisits(userId), row.showVisits)`. The section follows the mockup's `.vis` grid: one column on phones, two at `md`; each card has a small `Patch` that never stretches, the park name as `h3`, the summary in muted text, and each note as a `blockquote` with `dir="auto"`, `whitespace-pre-line`, `wrap-anywhere`, and its date beneath. It must render both on the server and inside the client preview, so no server-only imports.
- [ ] **Step 6: Run the gate.** Expected: green.
- [ ] **Step 7: Commit** `feat(share): visits and public notes on the shared page`

### Task 3: Choosing notes, one by one

**Files:** Create `src/components/visits/note-switch.tsx`. Modify `visit-draft.ts`, `visit-form.tsx`, `visit-list.tsx`, `visit-invite.tsx`, `visits-context.tsx`, `src/lib/visits-store.ts`, `src/lib/visits-api.ts`, `src/components/collection/park-dialog.tsx`. Test: `src/components/collection/park-dialog.test.tsx`, `src/components/visits/visits-context.test.tsx`.

**Consumes:** Task 1's types and `shown`. **Produces:**

```ts
// NoteSwitch({ on, label, disabled?, onChange }) – eye when on, lock when off, a Switch at the end, the row 44px tall
// VisitsApi.load(): Promise<{ visits: VisitsByPark; shown: boolean }>
// VisitsValue gains `shown: boolean` (false for guests, and until loaded)
// VisitList gains onShow(visit: Visit, on: boolean): Promise<void>
// Draft's fields gain `public: boolean`
```

- [ ] **Step 1: Failing tests** in `park-dialog.test.tsx`:
  - Each visit with a note has a switch. Off: "Only you can see this". On: "On my shared page". A visit without a note has none.
  - Turning one on calls `update(id, { …the visit as listed, public: true })`; turning it off sends `public: false`. If it fails, the switch goes back and an alert says "Couldn’t save that change. Try again."
  - The switches' accessible names include the date, so two are never the same: "Show October 14, 2022 note on my shared page".
  - The form has "Show on my shared page", off for a new visit, disabled while the note is blank. Clearing the note and typing again leaves it off.
  - Saving a new visit untouched sends `public: false`; switching it on sends `true`; editing a public note's text sends `"keep"`; switching it off sends `false`.
  - Changing only the switch counts as unsaved: closing asks "Discard your changes?".
  - With `shown: true` the form says "Your shared page shows your visits, with month and year at most." With `false` it doesn't.
  - While a visit is being written, the list's switches are hidden, as Edit and Delete are, but each note still says who can see it.
- [ ] **Step 2: Run** `npx vitest run --project unit src/components/collection src/components/visits`. Expected: FAIL.
- [ ] **Step 3: Implement.** `draftInput` returns `"keep"` when the draft started public and still is, otherwise the switch's value. The guest invitation's second line becomes "Keep notes that stay private unless you share them".
- [ ] **Step 4: Run the gate.** Expected: green.
- [ ] **Step 5: Commit** `feat(visits): choose which notes are on the shared page`

### Task 4: The share page

**Files:** Create `src/components/share/setup/public-notes.tsx`. Modify `page-switches.tsx`, `share-setup.tsx`, `preview-pane.tsx`, `full-preview.tsx`, `use-live-share.ts`. Test: `src/components/share/setup/share-setup.test.tsx`.

**Consumes:** `sharedVisits` (Task 2); `useVisits()` with `state`, `shown`, `reload`, `visitsFor` (Task 3). **Produces:**

```ts
// useLiveShare().setShow(show): Promise<void>   settles once that change has been saved or has failed
// SharedPage gains `visits: readonly SharedParkVisits[]` (guests: [])
```

- [ ] **Step 1: Failing tests:**
  - "On your page" has "Visit counts and dates", off, with "Friends see the month and year at most" beneath. It saves and goes back on failure like the others.
  - Once saved, `reload` is called, so the Collection page's form knows.
  - With two public notes: "2 public notes", "Choose these one by one in your collection", and links "Zion, October 14, 2022" to `/collection?park=zion`. With one: "1 public note". With none: "No public notes" and a "Go to your collection" link.
  - Both previews show exactly `sharedVisits(visits, show.visits)`: with the switch off, a public note without a date and no sign of a private one; turning it on adds the summary and month at once.
  - The line above the preview adds "visits to 3 parks" when the switch is on and "2 public notes" when there are any: "Friends see your name, map, 1 milestone, 14 patches, visits to 3 parks and 2 public notes."
  - While visits load, the page previews say "Loading your visits…". If loading failed: "Couldn’t load your visits, so they’re missing from this preview." with Try again.
  - Guests see none of these rows, and their preview has no Visits section.
- [ ] **Step 2: Run** `npx vitest run --project unit src/components/share`. Expected: FAIL.
- [ ] **Step 3: Implement.** Links use the owner's own exact dates: this list is for their eyes only and sits outside the preview.
- [ ] **Step 4: Run the gate.** Expected: green.
- [ ] **Step 5: Commit** `feat(share): choose and preview visits on the share page`

### Task 5: Privacy page, browser tests, release notes

**Files:** Modify `src/app/privacy/page.tsx`, its test, `e2e/share.spec.ts`, `e2e/visits.spec.ts`, `docs/HANDOFF.md`.

- [ ] **Step 1: Failing privacy test.** "Who can see it" no longer says visits and notes are never shown. It says, in these words: "Your visits and notes stay private unless you choose to show them. One switch shows how many times you visited each park and the year of your first visit, with the month and year on any note you share. Each note has its own switch. Nobody sees the exact day, or a note you haven’t switched on. Your “Want to go” list is never shown." And: "The apps you send a link in may read the page to make its card, including any notes on it." The stored list adds "which notes you show".
- [ ] **Step 2: Update the page.** Run its test. Expected: PASS.
- [ ] **Step 3: Browser test** "nothing about a visit is public until its owner says so", reading `/c/{code}` as a visitor with no session. Plant a private note, a public note and a day in 1987:
  1. Sharing on, nothing chosen: neither note, no `1987`.
  2. Turn the note on in Zion's window: the note is there; no `1987`, no "June".
  3. Turn on "Visit counts and dates": "2 visits, first in 1987" and "June 1987"; no "June 5", no private note, no visit id.
  4. Add a visit in the app: the count goes up without touching the share page.
  5. Turn the note off: it is gone on the next request.
  6. `/c/{code}/image` and the page's `<title>` and description are the same before step 1 and after step 3.
- [ ] **Step 4: Browser test**, tagged `@webkit`: the switch in the window by touch, and by keyboard alone on desktop. Add the shared page's visit cards to the existing patch-shape check.
- [ ] **Step 5: Look** at 390 and 1440, light and dark: the window's switches, the form, the share page's rows, and the shared page with 1 and 12 cards, a 500-character single word, and a right-to-left note. No sideways scrolling, no console errors.
- [ ] **Step 6: HANDOFF:** status row, a deviations entry with "Calls made here", and "restart the dev server: migration 0006".
- [ ] **Step 7: Run the gate and** `npm run test:e2e`. Expected: green.
- [ ] **Step 8: Commit** `feat(share): privacy page and browser tests for shared visits`

---

After Task 5: one independent review of the whole branch, then stop. Merging and pushing need the owner's go-ahead.
