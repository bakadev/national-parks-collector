# Richer Park Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the park page richer with more of NPS's own data: "When to go", photo captions, real hours and closures, passes, contact rows, playable videos and the park's outline. Tie it together with a sticky jump bar.

**Architecture:**
- Server: the NPS client maps more fields from the `/parks` response it already fetches, and adds one cached `multimedia/videos` call.
- Hours logic is a pure module.
- Park outlines are built once by a script (d3-geo plus our own simplifier) into committed JSON, and drawn in the header without any NPS call.
- The live sections render a small client jump bar first, then the sections in page order. Every section, and its jump-bar link, is omitted when it has no data.

**Tech Stack:** Next.js 16 App Router (RSC, webpack), React 19, Tailwind 4 with shadcn/Base UI, Vitest and Testing Library, Playwright, d3-geo (already a devDependency), tsx scripts.

**Spec:** `docs/superpowers/specs/2026-12-13-richer-park-page-design.md`

## Global Constraints

- Node 24 (`source ~/.nvm/nvm.sh && nvm use`). Keep `npm test`, `npm run lint`, `npm run typecheck` and `NPS_API_KEY= npm run build` green before each commit. Work test-first.
- The NPS key is used only in server code and scripts. Never print it, never put it in a `NEXT_PUBLIC_` variable, never call NPS from the browser.
- The map, collection and milestones must work without the key. With no key or a failed `/parks`, the page shows today's "Live park info is unavailable…" note and **no jump bar**.
- Every rendered NPS URL must pass the existing checks in `src/components/park/park-links.ts`. This covers video files, splash images, caption files and images, which use `isNpsUrl`; links use `isNpsLink`.
- Videos never autoplay or preload: `preload="none"`, and the `<video>` element is created only after the user presses play.
- "More" links point at `https://www.nps.gov/{code}/learn/photosmultimedia/index.htm`:
  - Under About the link text is exactly "More photos and videos on NPS ↗".
  - In Videos it is exactly "More videos on NPS ↗".
- Section headings and jump-bar labels, exactly, in page order: **About · Videos · When to go · Plan your visit**. Anchor ids: `park-about`, `park-videos`, `park-when`, `park-visit`.
- At most 4 videos are shown. At most 3 hours exceptions per hours set are listed.
- "Open 24 hours" is the exact text when every day of a set is "All Day". Closed exceptions read "Closed".
- Visual design matches the existing park-page style (`--park-*` tokens, `h2Class`, `labelClass`, 14–20px radii). New pieces take their pattern from Mobbin references, which the controller attaches to each task brief.
- Record decisions and deviations in `docs/HANDOFF.md` → Deviations log.

## Review Focus

1. **A small park with no videos, passes or exceptions** (American Samoa: `npsa`). Those sections and their jump-bar link simply aren't there. There is no empty box and no dangling link.
2. **Malformed NPS URLs.** The webcams endpoint returns `https://www.nps.govhttps://…`. Any video, splash or caption URL that fails `isNpsUrl` is dropped. A video with no usable MP4 is dropped entirely.
3. **Hours that aren't all "All Day"**, such as mixed values, empty strings or a missing `standardHours`. Show a compact week, or fall back to the free-text description. Never show "Open 24 hours" wrongly.
4. **Several hours sets** (Yosemite: park plus Hetch Hetchy). Each is shown under its name. Past or unparseable exception dates are ignored.
5. **Phones.** The sticky jump bar scrolls sideways when it doesn't fit. It never overlaps the sticky Collect bar at the bottom, and tapping a link lands the heading below the bar, not under it.

---

### Task 1: NPS client — more `/parks` fields

**Files:**
- Modify: `src/lib/nps/types.ts`, `src/lib/nps/client.ts` (`mapPark`)
- Test: `src/lib/nps/client.test.ts`

**Interfaces:**
- Produces (types in `types.ts`):
  ```ts
  type NpsWeekHours = Record<"monday"|"tuesday"|"wednesday"|"thursday"|"friday"|"saturday"|"sunday", string>;
  type NpsHoursException = { name: string; startDate: string; endDate: string; hours: NpsWeekHours | null };
  type NpsHours = { name: string; description: string; standardHours: NpsWeekHours | null; exceptions: NpsHoursException[] };
  type NpsPass = { cost: string; title: string; description: string };
  type NpsAddress = { type: string; line1: string; line2: string; line3: string; city: string; stateCode: string; postalCode: string };
  type NpsContacts = { phones: { type: string; number: string; extension: string }[]; emails: string[] };
  // NpsParkDetails gains:
  weatherInfo: string; entrancePasses: NpsPass[]; contacts: NpsContacts; addresses: NpsAddress[];
  operatingHours: NpsHours[]; // replaces { name, description }[]
  images: { url; altText; title; credit; caption: string }[];
  ```
- A week is `null` unless all 7 days are strings. Text fields go through `text()`.

- [ ] **Step 1: Write failing tests.** Extend the `PARK` fixture and add cases:
  - `"maps weatherInfo, captions and passes"`: `weatherInfo` cleaned; `images[0].caption === "Half Dome at dusk."`; `entrancePasses` equals `[{ cost: "70.00", title: "Annual Entrance - Park", description: "12 months" }]`.
  - `"maps standard hours and exceptions"`: all-"All Day" week round-trips; an exception `{ name: "Winter", startDate: "2027-01-01", endDate: "2027-03-01", exceptionHours: {…all "Closed"} }` maps to `hours` with 7 "Closed"; a set missing `standardHours` gives `standardHours: null`.
  - `"maps contacts and addresses"`: `phoneNumbers: [{ type: "Voice", phoneNumber: "(209) 372-0200", extension: "" }]` gives `phones[0].number === "(209) 372-0200"`; `emailAddresses: [{ emailAddress: "a@nps.gov" }]` gives `emails` equal to `["a@nps.gov"]`; empty strings are dropped; addresses map field-for-field.
  - `"tolerates missing new fields"`: a park without any of them gives `""` / `[]` / `{ phones: [], emails: [] }`.
- [ ] **Step 2:** `npx vitest run src/lib/nps/client.test.ts`. Expect FAIL.
- [ ] **Step 3:** Implement in `mapPark`. Update the one existing reader of `operatingHours` (`park-live-sections.tsx` uses `.description`) so it still compiles.
- [ ] **Step 4:** Run the tests again. Expect PASS. Then the full checks.
- [ ] **Step 5:** Commit `feat(nps): map weather, captions, hours, passes and contacts`.

### Task 2: NPS client — videos

**Files:**
- Modify: `src/lib/nps/types.ts`, `src/lib/nps/client.ts`, `src/components/park/nps-loaders.ts`
- Test: `src/lib/nps/client.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type NpsVideo = { id: string; title: string; description: string; credit: string; durationMs: number;
                    src: string; poster: string | null; captionsVtt: string | null; permalink: string };
  export async function getParkVideos(code: string, opts?: Options): Promise<NpsVideo[] | null>;
  export const loadParkVideos: (code: string) => Promise<NpsVideo[] | null>; // react cache, nps-loaders.ts
  ```
- Request: `multimedia/videos?parkCode={code}&limit=12`, revalidate 86400.
- Mapping rules:
  - `src` is the `versions[]` entry with `fileType: "video/mp4"` whose URL passes `isNpsUrl`, preferring `heightPixels === 720`, else the largest.
  - Drop videos with no such `src`.
  - `poster` is `splashImage.url` when it passes `isNpsUrl`, else `null`.
  - `captionsVtt` is the first `captionFiles[]` entry with `fileType: "text/vtt"`, language matching `/^en/i`, and a URL passing `isNpsUrl`.
  - `permalink` is `permalinkUrl` when it passes `isNpsLink`, else `""`.
- Return at most 4. Import `isNpsUrl` / `isNpsLink` from `@/components/park/park-links` or move them to `src/lib/nps/urls.ts`. If you move them, re-export them from park-links.

- [ ] **Step 1: Write failing tests:**
  - `"picks the 720p mp4 and keeps 4"`: 6 valid videos give 4; `src` ends with the 720 URL.
  - `"drops videos without a usable nps mp4"`: an off-host or `https://www.nps.govhttps://…` URL is dropped.
  - `"poster and captions only from nps hosts"`.
  - `"returns null without a key / on 500"`, the same shape as the existing details tests.
- [ ] **Step 2:** Run. Expect FAIL.
- [ ] **Step 3:** Implement, using `npsData` as-is.
- [ ] **Step 4:** Run. Expect PASS, plus the full checks.
- [ ] **Step 5:** Commit `feat(nps): fetch park videos`.

### Task 3: Hours logic

**Files:**
- Create: `src/lib/nps/hours.ts`
- Test: `src/lib/nps/hours.test.ts`

**Interfaces:**
- Consumes: `NpsHours`, `NpsWeekHours`, `NpsHoursException` (Task 1).
- Produces:
  ```ts
  /** "Open 24 hours", "Closed", or compact runs like "Mon–Fri 9:00AM - 5:00PM · Sat–Sun Closed". Null if week is null or any day is blank. */
  export function summarizeWeek(week: NpsWeekHours | null): string | null;
  /** Exceptions with endDate >= today (YYYY-MM-DD compare), sorted by startDate, max 3; unparseable dates dropped. */
  export function upcomingExceptions(list: NpsHoursException[], today: string): NpsHoursException[];
  /** "May 22 – Sep 7, 2027", or "Dec 24, 2026" for a one-day range; omits the first year when both years match. */
  export function formatDateRange(start: string, end: string): string;
  ```
- Days run Monday to Sunday. Consecutive days with identical text merge as `Mon–Fri`. A single day is `Sat`.

- [ ] **Step 1: Write failing tests**, one assertion each:
  - all "All Day" gives `"Open 24 hours"`;
  - all "Closed" gives `"Closed"`;
  - Mon–Fri `9:00AM - 5:00PM` with Sat–Sun Closed gives `"Mon–Fri 9:00AM - 5:00PM · Sat–Sun Closed"`;
  - one blank day gives `null`;
  - `null` gives `null`;
  - `upcomingExceptions` with today `2026-12-13` keeps one ending `2026-12-13`, drops one ending `2026-12-12`, drops `"bad"`, and caps at 3 in start order;
  - `formatDateRange("2027-05-22","2027-09-07")` gives `"May 22 – Sep 7, 2027"`;
  - `formatDateRange("2026-12-24","2026-12-24")` gives `"Dec 24, 2026"`;
  - a range across years gives `"Dec 20, 2026 – Jan 3, 2027"`.
- [ ] **Step 2:** Run. Expect FAIL.
- [ ] **Step 3:** Implement as pure string and date logic. Parse dates as UTC to avoid timezone drift.
- [ ] **Step 4:** Run. Expect PASS.
- [ ] **Step 5:** Commit `feat(nps): summarize park hours and closures`.

### Task 4: Park outlines (script, data, header)

**Files:**
- Create: `scripts/build-outlines.ts`, `src/lib/outline.ts`, `src/data/park-outlines.generated.json`, `src/components/park/park-outline.tsx`
- Modify: `package.json` (add `"gen:outlines": "tsx scripts/build-outlines.ts"`), `src/components/park/park-header.tsx`
- Test: `src/lib/outline.test.ts`, `src/components/park/park.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  // src/lib/outline.ts (pure, tested)
  export function simplifyRing(points: [number, number][], tolerance: number): [number, number][]; // Douglas–Peucker, keeps first/last
  export function outlinePath(polygons: [number, number][][][], box: number, tolerance: number): string | null; // lon/lat rings → SVG path "M…Z" fitted to box×box
  // src/data/park-outlines.generated.json: Record<slug, { d: string; w: number; h: number }>
  // src/components/park/park-outline.tsx
  export function ParkOutline({ slug, className }: { slug: string; className?: string }): JSX.Element | null;
  ```
- Projection, decided here because d3's spherical winding is a trap with NPS GeoJSON:
  - Project planar: `x = lon * cos(lat0)`, `y = -lat`, where `lat0` is the mean latitude of all points.
  - Fit to a `box` of 120 with `geoIdentity().fitExtent` or by hand, keeping the aspect ratio. Do **not** use `geoPath` with a spherical projection on raw rings.
  - Simplify each projected ring at tolerance 0.6px.
  - Drop rings whose bounding box is under 1.5px on both sides, unless that would drop every ring.
  - Round to 1 decimal.
- The script:
  - fetches `mapdata/parkboundaries/{npsParkCode}` for all 63 parks, sequentially, using the key from the environment or `.env.local`;
  - handles `Polygon` and `MultiPolygon` (outer rings only);
  - logs and skips failures without failing;
  - writes JSON with slugs sorted. Output is deterministic.
  - Target: the whole file under 150 KB.
- The header draws the outline as an `<svg role="img" aria-label="Outline of {fullName}">` filled with `currentColor` in a muted green (`text-primary/70`). It renders nothing when there's no entry.
  - Desktop: beside the facts row, about 96px tall.
  - Phones: keep the 3-stat row and show the outline centred under it, about 72px tall.
  - The final placement follows the Mobbin reference the controller attaches. Placement is a design call, not a spec requirement.

- [ ] **Step 1: Write failing tests:**
  - `simplifyRing` on a straight 5-point line keeps 2 points;
  - an L shape keeps its corner;
  - `outlinePath` of a unit square fits the box (`M0 0…Z`-shaped, every coordinate within [0,120]);
  - a MultiPolygon gives a path with 2 `M`;
  - empty input gives `null`;
  - in `park.test.tsx`, the header renders `img` named "Outline of Yosemite National Park" when the generated data has `yosemite`, and nothing for a slug that has no entry. Mock the JSON import.
- [ ] **Step 2:** Run. Expect FAIL.
- [ ] **Step 3:** Implement `outline.ts`, the script and the component.
- [ ] **Step 4:** Run `npm run gen:outlines`. Check the log: expect 63 written, or a named list of skips. Check the file size. Commit the JSON.
- [ ] **Step 5:** Full checks, then commit `feat: draw each park's outline in the header`.

### Task 5: About, When to go, Plan your visit

**Files:**
- Modify: `src/components/park/park-live-sections.tsx` (split into `src/components/park/sections/*.tsx` if it passes about 300 lines)
- Test: `src/components/park/park.test.tsx`

**Interfaces:**
- Consumes: Task 1 types, and `summarizeWeek`, `upcomingExceptions`, `formatDateRange` (Task 3).
- `ParkLiveSections` now renders, in order:
  1. alerts (unchanged);
  2. About (`#park-about`): paragraphs, up to 3 photos with credit, and the caption under each when it differs from the title. Then "More photos and videos on NPS ↗".
  3. a slot for Videos (Task 6);
  4. a row with **When to go** (`#park-when`: `weatherInfo` paragraphs) and **Plan your visit** (`#park-visit`, now a visible h2 inside the existing aside).
- Plan your visit holds, each block only when it has content:
  - **Hours**: per set, a name label when there are 2 or more sets; `summarizeWeek` or the description fallback; then upcoming exceptions as "Name · date range · summary".
  - **Entrance fee** (existing), then passes as "Annual pass $70 · {title}".
  - **Activities** (existing).
  - **Contact**: rows with an icon (lucide `Phone`, `Mail`, `MapPin`) and a trailing ↗ or →, in the DoorDash store-info pattern:
    - phone links to `tel:` (digits only), preferring type "Voice";
    - email links to `mailto:`;
    - address: prefer "Physical", rendered "line1, city, ST zip", linking to `https://www.google.com/maps/search/?api=1&query=…`.
- Today's date for exceptions comes from `new Date().toISOString().slice(0,10)` at render.

- [ ] **Step 1: Write failing tests** with a full-details fixture and a sparse one (the shape of American Samoa: no passes, no exceptions, one set):
  - the headings appear in order: About, When to go, Plan your visit;
  - "Open 24 hours" is shown;
  - for the Yosemite-shaped fixture the set names are shown;
  - an exception line shows "May 22 – Sep 7, 2027";
  - the passes line shows only when there are passes;
  - `tel:2093720200`, `mailto:` and the maps hrefs are correct;
  - captions are shown;
  - the "More photos and videos on NPS ↗" href is correct;
  - the sparse fixture has no "When to go" when `weatherInfo` is empty;
  - the no-details path still shows the unavailable note.
- [ ] **Step 2:** Run. Expect FAIL.
- [ ] **Step 3:** Implement, and update `ParkLiveSkeleton` so the layout doesn't jump.
- [ ] **Step 4:** Run. Expect PASS, plus the full checks. Look at `/parks/yosemite` and `/parks/american-samoa` in the dev server (port 3100) at 1280px and 390px, in light and dark.
- [ ] **Step 5:** Commit `feat(park): when to go, hours, passes, contact and captions`.

### Task 6: Videos section

**Files:**
- Create: `src/components/park/park-videos.tsx` (client), `src/components/park/park-videos.test.tsx`
- Modify: `src/components/park/park-live-sections.tsx` (fetch `loadParkVideos` alongside details and alerts; render into the slot)

**Interfaces:**
- Consumes: `NpsVideo[]`, `loadParkVideos` (Task 2).
- Produces: `export function ParkVideos({ videos, moreHref, parkName }: { videos: NpsVideo[]; moreHref: string; parkName: string })`. It renders nothing when `videos` is empty.
- Layout:
  - A `#park-videos` section with h2 "Videos".
  - A grid of cards: 2 columns on desktop; on phones a horizontal snap-scroll row, or 1 column, per the Mobbin reference.
  - Each card is a 16:9 poster: the `poster` image, or a placeholder in the park palette with the park name. It has a centred play button (`aria-label="Play {title}"`), and the title and duration (`m:ss`) below.
  - Pressing play swaps the card media for `<video controls autoPlay playsInline preload="none" src={src}>`, with `<track kind="captions" srcLang="en" label="English" src={captionsVtt} default>` when there is one. Only one video plays at a time: starting another pauses the current one.
  - Then "More videos on NPS ↗".
- A failed videos fetch (`null`) is treated as an empty list.

- [ ] **Step 1: Write failing tests:**
  - with 2 videos, 2 cards appear with titles and durations `8:58` and `7:33`;
  - there is no `<video>` before a play click;
  - a click renders a `<video>` with the right `src` and a captions track;
  - a video without a poster shows the placeholder;
  - an empty list renders nothing;
  - in `park.test.tsx`, a null videos fetch means no Videos heading.
- [ ] **Step 2:** Run. Expect FAIL.
- [ ] **Step 3:** Implement. Images use `next/image` (www.nps.gov is already in `remotePatterns`).
- [ ] **Step 4:** Run. Expect PASS, plus the full checks. Play a Yosemite video in the browser.
- [ ] **Step 5:** Commit `feat(park): playable NPS videos`.

### Task 7: Jump bar, docs, e2e

**Files:**
- Create: `src/components/park/park-jump-bar.tsx` (client), `src/components/park/park-jump-bar.test.tsx`
- Modify: `src/components/park/park-live-sections.tsx`, `e2e/collect.spec.ts`, or a new `e2e/park.spec.ts`, `docs/HANDOFF.md`, `README.md` (mention `gen:outlines` if scripts are listed there)

**Interfaces:**
- Produces: `export function ParkJumpBar({ sections }: { sections: { id: string; label: string }[] })`. It renders nothing when there are fewer than 2 sections.
- `ParkLiveSections` builds `sections` from what it will actually render, in order: About, Videos, When to go, Plan your visit. It renders the bar first, so there is no bar while loading or when unavailable.
- Behaviour:
  - `<nav aria-label="On this page">` is `sticky top-0 z-20` with the page background, and a bottom border once stuck.
  - Links are `href="#id"`.
  - The current section, tracked with IntersectionObserver, gets `aria-current="location"` and the header nav's underline style.
  - It overflows sideways on phones, with no visible scrollbar, and scrolls the active link into view.
  - Section headings get `scroll-mt-[64px]`, or the bar's height, so they land below the bar.
  - It never overlaps the phone's bottom Collect bar.
- HANDOFF:
  - a deviations entry for the park-page redesign (owner's approval 2026-12-13, layout C);
  - backlog entries for topics, webcams and audio (dropped);
  - the `gen:outlines` script, noting that it needs the key locally.

- [ ] **Step 1: Write failing tests:**
  - with 4 sections, 4 links appear in order with the correct hrefs;
  - with 1 section, nothing renders;
  - mocking IntersectionObserver to report `park-when` gives that link `aria-current="location"`;
  - in `park.test.tsx`, the sparse fixture with no videos and no weather has no "Videos" or "When to go" link;
  - no details means no nav named "On this page".
  - e2e, run without a key: `/parks/yosemite` shows the outline img and the unavailable note, and no "On this page" nav.
- [ ] **Step 2:** Run. Expect FAIL.
- [ ] **Step 3:** Implement and update the docs.
- [ ] **Step 4:** Run `npm test`, lint, typecheck, `NPS_API_KEY= npm run build` and `npm run test:e2e`. Expect everything green. Check in the browser at 390px that the bar sticks, scrolls sideways and clears the Collect bar, and that tapping "Plan your visit" lands the heading visible below the bar.
- [ ] **Step 5:** Commit `feat(park): sticky jump bar`.

### Task 8: Collapsed alerts and photo viewer (owner addendum)

**Files:**
- Create:
  - `src/components/park/park-alerts.tsx` (client), or a sections file if Task 5 split them;
  - `src/components/park/photo-viewer.tsx` (client);
  - tests next to each.
- Modify: the About section and the alerts call in `park-live-sections.tsx`.

**Interfaces:**
- `export function ParkAlerts({ alerts }: { alerts: NpsAlert[] })`. It renders nothing when the list is empty.
  - The heading is "Current alerts ({n})" with `id="park-alerts"`.
  - It is an accordion with `multiple`, every item closed by default. Items are ordered with closures and danger (`WARNING_CATEGORIES`) first, otherwise in the original order.
  - Each trigger is a button holding the icon and title. The panel holds the description and the "More info ↗" link, which shows only when `isNpsLink` passes.
- `export function PhotoViewer({ images, startIndex, open, onOpenChange, parkName })` over `{ url, altText, title, credit, caption }[]`.
  - It is a Base UI Dialog styled as a full-screen dark viewer.
  - It shows the counter "{i+1} / {n}", a Close button (`aria-label="Close photos"`), and prev and next buttons (`aria-label="Previous photo"` / `"Next photo"`) that wrap around.
  - Left and right arrow keys move between photos; Esc closes.
  - The caption and credit sit below the image, which is drawn with `next/image` and `sizes="100vw"`.
- About: each of the 3 thumbnails becomes a button (`aria-label="Open photo: {title or alt}"`) that opens the viewer at its index. The viewer receives every image that passes `isNpsUrl`, not only the 3 shown.

- [ ] **Step 1: Write failing tests:**
  - Alerts:
    - with 3 alerts where the third is "Park Closure", the closure's row comes first;
    - no description text is visible until its trigger is clicked;
    - clicking shows the description and the "More info ↗" link;
    - two rows can be open at once;
    - the heading reads "Current alerts (3)";
    - an empty list renders nothing.
  - Viewer:
    - clicking the 2nd thumbnail opens a dialog showing "2 / 5" and that photo's caption;
    - Next on the last photo wraps to "1 / 5";
    - ArrowLeft moves back one;
    - Close and Esc close the dialog;
    - images failing `isNpsUrl` are excluded from the count.
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement, following the existing alert styling (amber for warnings) and the shadcn/Base UI components already in `src/components/ui`.
- [ ] **Step 4:** Run the full gate. Check `/parks/zion` (6 alerts) and `/parks/yosemite` (photos) in the browser at 1280px and 390px, in light and dark mode.
- [ ] **Step 5:** Commit `feat(park): collapsed alerts and a photo viewer`.

### Task 9: Smoother outlines (owner addendum)

**Files:**
- Modify: `src/lib/outline.ts`, `src/lib/outline.test.ts`, `scripts/build-outlines.ts` (if needed), `src/data/park-outlines.generated.json` (regenerated).

**Interfaces:**
- Add `export function smoothRing(ring: [number, number][], passes: number): [number, number][]`. This is closed-ring Chaikin: each edge a→b becomes the points at 0.75a+0.25b and 0.25a+0.75b, repeated `passes` times.
- `outlinePath` and `outlineShape` apply it after simplification and before rounding, with `passes = 2`.
- Rounding to 1 decimal and the duplicate-point removal stay.
- Smooth only after fitting to the box, so `w` and `h` still describe the drawn path. Shrinkage from corner-cutting stays inside the box.

- [ ] **Step 1: Write failing tests:**
  - `smoothRing` of a unit square with 1 pass gives 8 points, the first being `[0.25, 0]` for a ring starting at `[0,0]→[1,0]`;
  - 2 passes give 16 points;
  - every point stays inside the original bounding box;
  - 0 passes return the ring unchanged.
- [ ] **Step 2:** Run the tests. Expect FAIL.
- [ ] **Step 3:** Implement it, and apply it in `outlinePath`/`outlineShape`.
- [ ] **Step 4:** Run `npm run gen:outlines`. Expect 61 written and 2 named skips, with the file under 150 KB. If it grows past that, raise the simplification tolerance before smoothing; don't drop the smoothing. Run the full gate. Check yosemite, mesa-verde and bryce-canyon in the browser.
- [ ] **Step 5:** Commit `feat(outlines): smooth the park outlines`.
