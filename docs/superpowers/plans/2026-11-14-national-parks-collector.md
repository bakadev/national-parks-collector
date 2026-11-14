# National Parks Collector Implementation Plan

> **For agentic workers:** Read `docs/HANDOFF.md` first: status, decisions, environment and ground rules. If the superpowers skills are available, use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to run this plan task by task. If not, work through the tasks in order, following each step's checkbox (`- [ ]`) exactly: test first, then implement, then verify, then commit.

**Goal:** A single-user Next.js site where the owner collects the 63 U.S. National Parks: a stylized map with pins, patch-style badges, milestones, live NPS park info, all containerized and auto-deployed to their VPS.

**Architecture:** Static park data (manifest, precomputed map geometry, art index) ships with the app. Collection state lives in `localStorage` behind a `CollectionStore` interface and is read client-side with `useSyncExternalStore`. Everything derived (milestones, completed states, celebrations) is computed from that state, never stored. NPS data is fetched only in server code and cached with Next revalidation.

**Tech Stack:** Next.js (latest, App Router, `output: "standalone"`), React 19, TypeScript, Tailwind v4, shadcn/ui, next-themes, Vitest + Testing Library (jsdom), Playwright, d3-geo + topojson-client + us-atlas (build-time script only), sharp (art script only), canvas-confetti, Docker, GitHub Actions → GHCR → VPS.

**Spec:** `docs/superpowers/specs/2026-11-14-national-parks-collector-design.md`. **Visual reference:** the approved mockups in `design/canvas/`. Read `design/canvas/README.md` for how to read them and which board covers what. Each UI task names its boards. Match them; they're HTML with inline styles, so exact sizes, colors and copy are in the source. **Art prompts:** `design/art-prompts.md`.

## Global Constraints

- Exactly the 63 designated National Parks; no other NPS units.
- A park is collected or not. The only stored per-park field is `collectedAt` (ISO string), and the UI never presents it as a visit date (the celebration says "Collected · {date}").
- `NPS_API_KEY` is read only in server code. Never prefix it with `NEXT_PUBLIC_`, never bake it into the Docker image.
- The map, collection, milestones and celebrations must work with no NPS key and with the NPS API down.
- Server-rendered HTML always shows the "not collected" state. Collected state appears after hydration with no hydration warnings.
- Art files never contain text. The `Patch` component draws the shield, white border, dark name band, park name and "· NATIONAL PARK ·" in Oswald.
- Uncollected = `grayscale(1)` + opacity ~0.42 in CSS on the same image.
- Fonts: Oswald (display, headings, patch lettering) and Inter (body), via `next/font/google`.
- Palette (theme tokens): background `#f5f2ec`, card `#fbf8f2`, ink `#1d2b28`, muted ink `#4f5a54`, forest/primary `#1f4d3a`, sunset/accent `#e0782f`, accent text `#b4521a`, border `#e2dbcd`, state-complete fill `#b9d3b0`. Dark mode gets equivalents via shadcn tokens.
- Breakpoint: "phone" means `< 768px` (Tailwind `md`).
- Touch targets are at least 44px. Pins and icon buttons have `aria-label`s.
- Celebrations respect `prefers-reduced-motion` (fade only, no confetti, no scale).
- Docker image name `ghcr.io/bakadev/national-parks-collector:latest`, container name `national-parks-collector`, port 3000, VPS dir `/opt/docker/national-parks-collector`, external network `proxy`.

## Review Focus

1. **A broken or foreign `localStorage` value** (invalid JSON, `version: 2`, unknown slugs, `collectedAt` not a date, storage throwing in private mode) must load as an empty or cleaned collection and never crash the page. Tests are in Task 3.
2. **A mistyped or old park URL** (`/parks/zoin`, `/parks/ZION`, `/parks/`) shows the 404 page with a link back to the map, never a crash or a blank page. Tests are in Tasks 13 and 15.
3. **NPS returning something odd** (empty `data` array, missing fields, non-200, a request that hangs) still renders the park page with "Live park info unavailable" or partial sections. Tests are in Task 6.
4. **Un-collect then re-collect, or toggling quickly.** Un-collecting never celebrates. Re-collecting celebrates the park again. A milestone celebrates only on the not-unlocked → unlocked transition, never just because it is still unlocked. Tests are in Tasks 4 and 9.
5. **Two tabs open.** Collecting in one tab updates the other via the `storage` event, without celebrating in the passive tab. Tests are in Task 3.

---

## File Structure

```
src/
  app/
    layout.tsx                 fonts, ThemeProvider, CollectionProvider, CelebrationProvider, AppHeader, MobileTabBar
    globals.css                Tailwind + shadcn tokens (palette above)
    page.tsx                   Home
    collection/page.tsx        Collection
    parks/[slug]/page.tsx      Park page (static params for 63)
    parks/[slug]/not-found.tsx
    icon.svg                   copied from brand mark
  data/
    parks.ts                   PARKS manifest (63) + Park type
    regions.ts                 REGIONS (id, label, order)
    states.ts                  STATE_NAMES, STATE_FIPS
    milestones.ts              MILESTONES defs
    map.generated.json         output of scripts/build-map.ts (committed)
    art-index.generated.json   output of scripts/build-art-index.ts (gitignored, built in predev/prebuild)
  lib/
    parks.ts                   getPark, parksByRegion, statesWithParks
    states.ts                  completedStates, newlyCompletedStates
    milestones.ts              milestoneProgress, newlyUnlocked
    art.ts                     patchSrc, badgeSrc
    collection/
      types.ts                 CollectionData, CollectionStore
      local-storage-store.ts   LocalStorageStore
      sanitize.ts              sanitizeCollection
      context.tsx              CollectionProvider, useCollection
    nps/
      client.ts                getParkDetails, getParkAlerts
      types.ts
  components/
    patch.tsx                  Patch
    milestone-badge.tsx        MilestoneBadge (art + ring + number chip)
    app-header.tsx             desktop nav + overflow menu (Appearance)
    mobile-tab-bar.tsx
    celebration/
      celebration-context.tsx  CelebrationProvider, useCollectAction
      celebration-dialog.tsx
    map/
      us-map.tsx               region SVGs + pins layout
      map-pin.tsx
      park-card.tsx            ParkCardContent + ResponsiveParkCard (Popover ≥md, Drawer <md)
      park-search.tsx          Command combobox
    home/ home-hero.tsx, next-milestone.tsx, recently-collected.tsx
    collection/ milestone-grid.tsx, milestone-detail.tsx, collection-controls.tsx, patch-grid.tsx
    park/ park-header.tsx, park-live-sections.tsx, sticky-collect-bar.tsx
public/
  patches/ {slug}.webp, placeholder.webp
  badges/ {milestoneId}.webp
  brand/ mark.svg
  art/ home-header.webp, map-texture.webp
scripts/
  import-art.ts                design/generated → public (webp via sharp)
  build-art-index.ts           scans public/patches + public/badges → src/data/art-index.generated.json
  build-map.ts                 us-atlas → src/data/map.generated.json
tests/ (colocated *.test.ts(x) next to source instead; e2e/ for Playwright)
Dockerfile, compose.yaml, .dockerignore
.github/workflows/deploy.yml
deploy/national-parks-collector.docker-compose.yml
```

Tests are colocated as `*.test.ts(x)`. Playwright specs live in `e2e/`.

---

### Task 1: Scaffold the project

**Files:**
- Create: Next.js app at repo root, `vitest.config.ts`, `vitest.setup.ts`, `src/app/globals.css` (tokens), `src/app/layout.tsx` (fonts only for now), `src/lib/smoke.test.ts`
- Modify: `.gitignore` (keep existing `.env*.local`/`.env` rules)

- [ ] **Step 1: Init git and commit existing material**

```bash
git init -b main
git add .gitignore docs design CLAUDE.md AGENTS.md
git commit -m "docs: design spec, plan, handoff and design assets"
```
`.env.local` must not be staged (it's already ignored). Check with `git status`.

- [ ] **Step 2: Scaffold Next.js into a temp dir and move it in** (create-next-app refuses non-empty dirs)

```bash
npx create-next-app@latest /tmp/npc-scaffold --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --no-turbopack --yes
rsync -a --exclude .git --exclude .gitignore --exclude CLAUDE.md --exclude AGENTS.md /tmp/npc-scaffold/ ./
# if the scaffold generated its own CLAUDE.md/AGENTS.md, merge any useful Next.js guidance into ours by hand
cat /tmp/npc-scaffold/.gitignore >> .gitignore   # then dedupe by hand
```

- [ ] **Step 3: shadcn + deps**

```bash
npx shadcn@latest init -d
npx shadcn@latest add button dialog drawer popover command dropdown-menu tooltip toggle-group
npm i next-themes canvas-confetti
npm i -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom @types/canvas-confetti tsx sharp d3-geo topojson-client us-atlas @types/d3-geo @types/topojson-client @playwright/test
```

- [ ] **Step 4: Configure.** `next.config.ts`: `output: "standalone"`, `images.remotePatterns` for `https://www.nps.gov/**`. `vitest.config.ts`: jsdom env, `@` alias, setup file importing `@testing-library/jest-dom/vitest`. package.json scripts: `"test": "vitest run"`, `"test:watch": "vitest"`, `"test:e2e": "playwright test"`, `"gen:map": "tsx scripts/build-map.ts"`, `"import:art": "tsx scripts/import-art.ts"`, `"predev"` and `"prebuild": "tsx scripts/build-art-index.ts"` (the script lands in Task 5; add the hooks then). `globals.css`: map the Global Constraints palette onto shadcn tokens (`--background`, `--card`, `--primary`, `--accent`, `--border`, `--muted-foreground`, plus `--state-complete`) for light, with dark equivalents. `layout.tsx`: Oswald (500/600/700) as `--font-display`, Inter as `--font-sans`.

- [ ] **Step 5: Smoke test.** `src/lib/smoke.test.ts`: `expect(1 + 1).toBe(2)`. Run `npm test` → 1 passed. Run `npm run build` → succeeds.

- [ ] **Step 6: Commit** `git add -A && git commit -m "chore: scaffold Next.js, shadcn, vitest"`

---

### Task 2: Park manifest, regions, states

**Files:**
- Create: `src/data/parks.ts`, `src/data/regions.ts`, `src/data/states.ts`, `src/lib/parks.ts`, `src/lib/states.ts`, `src/lib/parks.test.ts`, `src/lib/states.test.ts`

**Interfaces:**
- Produces:
  - `type RegionId = "alaska" | "pacific" | "southwest" | "rockies" | "midwest" | "southeast" | "northeast" | "islands"`
  - `type Park = { slug: string; name: string; states: string[]; npsParkCode: string; lat: number; lng: number; established: number; acres: number; region: RegionId; pinOffset?: { dx: number; dy: number } }`
  - `PARKS: readonly Park[]` (alphabetical by slug)
  - `REGIONS: { id: RegionId; label: string }[]` in this order with these labels: alaska "Alaska", pacific "Pacific West", southwest "Southwest", rockies "Rocky Mountains", midwest "Midwest & Plains", southeast "Southeast", northeast "Northeast & Mid-Atlantic", islands "Islands"
  - `STATE_NAMES: Record<string, string>` (two-letter code → name, incl. `AS` "American Samoa", `VI` "U.S. Virgin Islands"), `STATE_FIPS: Record<string, string>` (code → 2-digit FIPS, e.g. UT "49", AS "60", VI "78")
  - `getPark(slug: string): Park | undefined`, `parksByRegion(): { region: (typeof REGIONS)[number]; parks: Park[] }[]`, `statesWithParks(): string[]`
  - `completedStates(collected: ReadonlySet<string>): string[]`, `newlyCompletedStates(before: ReadonlySet<string>, after: ReadonlySet<string>): string[]`

The manifest values below are decisions. Fill `lat`/`lng` from the NPS API `/parks?parkCode=` (`latitude`/`longitude`), using a throwaway `curl` with `NPS_API_KEY` from `.env.local`. If there's no key, use the coordinates from the same Wikipedia table. Note that Sequoia and Kings Canyon share `seki`, so give them their own coordinates from Wikipedia. Fill `established` (year) and `acres` from the "List of national parks of the United States" table on Wikipedia. Leave `pinOffset` empty; Task 7 sets it.

| slug | name | states | npsParkCode | region |
|---|---|---|---|---|
| acadia | Acadia | ME | acad | northeast |
| american-samoa | American Samoa | AS | npsa | islands |
| arches | Arches | UT | arch | southwest |
| badlands | Badlands | SD | badl | midwest |
| big-bend | Big Bend | TX | bibe | southwest |
| biscayne | Biscayne | FL | bisc | southeast |
| black-canyon-of-the-gunnison | Black Canyon of the Gunnison | CO | blca | rockies |
| bryce-canyon | Bryce Canyon | UT | brca | southwest |
| canyonlands | Canyonlands | UT | cany | southwest |
| capitol-reef | Capitol Reef | UT | care | southwest |
| carlsbad-caverns | Carlsbad Caverns | NM | cave | southwest |
| channel-islands | Channel Islands | CA | chis | pacific |
| congaree | Congaree | SC | cong | southeast |
| crater-lake | Crater Lake | OR | crla | pacific |
| cuyahoga-valley | Cuyahoga Valley | OH | cuva | midwest |
| death-valley | Death Valley | CA, NV | deva | pacific |
| denali | Denali | AK | dena | alaska |
| dry-tortugas | Dry Tortugas | FL | drto | southeast |
| everglades | Everglades | FL | ever | southeast |
| gates-of-the-arctic | Gates of the Arctic | AK | gaar | alaska |
| gateway-arch | Gateway Arch | MO | jeff | midwest |
| glacier | Glacier | MT | glac | rockies |
| glacier-bay | Glacier Bay | AK | glba | alaska |
| grand-canyon | Grand Canyon | AZ | grca | southwest |
| grand-teton | Grand Teton | WY | grte | rockies |
| great-basin | Great Basin | NV | grba | pacific |
| great-sand-dunes | Great Sand Dunes | CO | grsa | rockies |
| great-smoky-mountains | Great Smoky Mountains | NC, TN | grsm | southeast |
| guadalupe-mountains | Guadalupe Mountains | TX | gumo | southwest |
| haleakala | Haleakalā | HI | hale | islands |
| hawaii-volcanoes | Hawaiʻi Volcanoes | HI | havo | islands |
| hot-springs | Hot Springs | AR | hosp | midwest |
| indiana-dunes | Indiana Dunes | IN | indu | midwest |
| isle-royale | Isle Royale | MI | isro | midwest |
| joshua-tree | Joshua Tree | CA | jotr | pacific |
| katmai | Katmai | AK | katm | alaska |
| kenai-fjords | Kenai Fjords | AK | kefj | alaska |
| kings-canyon | Kings Canyon | CA | seki | pacific |
| kobuk-valley | Kobuk Valley | AK | kova | alaska |
| lake-clark | Lake Clark | AK | lacl | alaska |
| lassen-volcanic | Lassen Volcanic | CA | lavo | pacific |
| mammoth-cave | Mammoth Cave | KY | maca | southeast |
| mesa-verde | Mesa Verde | CO | meve | rockies |
| mount-rainier | Mount Rainier | WA | mora | pacific |
| new-river-gorge | New River Gorge | WV | neri | northeast |
| north-cascades | North Cascades | WA | noca | pacific |
| olympic | Olympic | WA | olym | pacific |
| petrified-forest | Petrified Forest | AZ | pefo | southwest |
| pinnacles | Pinnacles | CA | pinn | pacific |
| redwood | Redwood | CA | redw | pacific |
| rocky-mountain | Rocky Mountain | CO | romo | rockies |
| saguaro | Saguaro | AZ | sagu | southwest |
| sequoia | Sequoia | CA | seki | pacific |
| shenandoah | Shenandoah | VA | shen | northeast |
| theodore-roosevelt | Theodore Roosevelt | ND | thro | midwest |
| virgin-islands | Virgin Islands | VI | viis | islands |
| voyageurs | Voyageurs | MN | voya | midwest |
| white-sands | White Sands | NM | whsa | southwest |
| wind-cave | Wind Cave | SD | wica | midwest |
| wrangell-st-elias | Wrangell–St. Elias | AK | wrst | alaska |
| yellowstone | Yellowstone | ID, MT, WY | yell | rockies |
| yosemite | Yosemite | CA | yose | pacific |
| zion | Zion | UT | zion | southwest |

- [ ] **Step 1: Write failing tests** in `src/lib/parks.test.ts`:
  - `PARKS.length === 63`, and slugs are unique.
  - `getPark("sequoia")!.npsParkCode === "seki"` and `getPark("kings-canyon")!.npsParkCode === "seki"`.
  - Every park: `lat` in [-15, 72], `lng` in [-171, -64], `established` in [1872, 2026], `acres > 0`, and every state code is a key of `STATE_NAMES`.
  - Region counts: alaska 8, pacific 14, southwest 12, rockies 7, midwest 9, southeast 6, northeast 3, islands 4.
  - `statesWithParks().length === 32`, and it includes `"ID"`, `"AS"` and `"VI"`.

  In `src/lib/states.test.ts`:
  - With MOCK14 = `["acadia","shenandoah","great-smoky-mountains","rocky-mountain","death-valley","joshua-tree","kings-canyon","sequoia","yosemite","grand-canyon","canyonlands","arches","bryce-canyon","zion"]`, `completedStates(new Set(MOCK14)).sort()` equals `["ME","NC","TN","VA"]`.
  - `newlyCompletedStates(MOCK14 set, MOCK14 + "capitol-reef")` equals `["UT"]`.
  - `newlyCompletedStates(after, before)` (un-collecting) equals `[]`.
  - Yellowstone alone completes `ID` but not `MT` or `WY`.
- [ ] **Step 2: Run** `npm test -- parks states` → FAIL (modules missing).
- [ ] **Step 3: Implement** the data files and helpers. A state is complete when every park whose `states` includes it is collected.
- [ ] **Step 4: Run** `npm test -- parks states` → PASS.
- [ ] **Step 5: Commit** `feat: park manifest, regions, state completion`

---

### Task 3: Collection store and React binding

**Files:**
- Create: `src/lib/collection/{types,sanitize,local-storage-store}.ts`, `src/lib/collection/context.tsx`, plus a test file for each

**Interfaces:**
- Consumes: `getPark` (Task 2)
- Produces:
  - `type CollectionData = { version: 1; parks: Record<string, { collectedAt: string }> }`
  - `EMPTY_COLLECTION: CollectionData`
  - `interface CollectionStore { getSnapshot(): CollectionData; subscribe(listener: () => void): () => void; setCollected(slug: string, collected: boolean, now?: Date): void }`. This is the seam the later database store replaces. No backup/export/import exists (owner's decision).
  - `sanitizeCollection(raw: unknown): { data: CollectionData; dropped: string[] }`
  - `class LocalStorageStore implements CollectionStore` with `constructor(storage?: Storage | null, key = "parks-collector:v1")`
  - `CollectionProvider({ store?, children })`, `useCollection(): { data: CollectionData; collected: ReadonlySet<string>; hydrated: boolean; store: CollectionStore }`. `getServerSnapshot` returns `EMPTY_COLLECTION`, and `hydrated` is false until after mount.

`getSnapshot` must return the same object reference until something changes (a `useSyncExternalStore` requirement). Cache the parsed value and re-read only on writes or `storage` events.

- [ ] **Step 1: Failing tests.**

  `sanitize.test.ts`:
  - `null`, `"x"`, `[]` and `{version: 2}` all → EMPTY with `dropped: []`.
  - Unknown slug `"narnia"` → removed and listed in `dropped`.
  - An entry with `collectedAt: "not a date"` → kept, with `collectedAt` set to `new Date(0).toISOString()`.
  - Extra unknown keys are ignored.

  `local-storage-store.test.ts` (with a fake `Storage`):
  - `setCollected("zion", true, new Date("2026-11-14T12:00:00Z"))` persists under `parks-collector:v1` and notifies subscribers.
  - Snapshot identity is stable across two `getSnapshot()` calls with no write in between.
  - Invalid JSON in storage → EMPTY, no throw.
  - A storage whose `getItem`/`setItem` throw → works in memory, no throw.
  - Collecting an already-collected park keeps its original `collectedAt`.
  - Un-collecting removes the entry.
  - A `window` `storage` event for the key (fired via `dispatchEvent(new StorageEvent("storage", { key, newValue }))`) updates the snapshot and notifies subscribers.

  `context.test.tsx`:
  - The first render in a component reading `useCollection().hydrated` is `false`. After the effect it's `true`.
  - With a store pre-seeded with zion, `collected.has("zion")` is true after hydration.
- [ ] **Step 2: Run** `npm test -- collection` → FAIL.
- [ ] **Step 3: Implement.** `LocalStorageStore` defaults `storage` to `globalThis.localStorage` inside a try/catch, falling back to `null` (in-memory).
- [ ] **Step 4: Run** `npm test -- collection` → PASS.
- [ ] **Step 5: Commit** `feat: localStorage collection store`

---

### Task 4: Milestones

**Files:**
- Create: `src/data/milestones.ts`, `src/lib/milestones.ts`, `src/lib/milestones.test.ts`

**Interfaces:**
- Consumes: `CollectionData` (Task 3), `PARKS` (Task 2)
- Produces:
  - `type MilestoneId = "first" | "ten" | "q" | "f" | "all" | "m5" | "ak" | "b48"`
  - `type Milestone = { id: MilestoneId; name: string; howTo: string; rule: { kind: "count"; n: number } | { kind: "set"; slugs: string[] } }`
  - `MILESTONES: Milestone[]` in this order:
    - first: "First park", "Collect your first national park.", count 1
    - ten: "10 parks", "Collect 10 national parks.", count 10
    - q: "25 parks", "Collect 25 national parks.", count 25
    - f: "50 parks", "Collect 50 national parks.", count 50
    - all: "All 63", "Collect every national park.", count 63
    - m5: "Mighty 5", "Collect all 5 of Utah's national parks.", set arches, bryce-canyon, canyonlands, capitol-reef, zion
    - ak: "Last Frontier", "Collect all 8 Alaska national parks.", set of the 8 alaska-region slugs
    - b48: "Beyond the Lower 48", "Collect all 12 parks outside the lower 48.", set alaska 8 + haleakala, hawaii-volcanoes, american-samoa, virgin-islands
  - `milestoneProgress(m: Milestone, data: CollectionData): { got: number; of: number; unlocked: boolean; remaining: string[]; unlockedAt: string | null }`
  - `newlyUnlocked(before: CollectionData, after: CollectionData): Milestone[]`

`unlockedAt` for a count rule is the `n`-th earliest `collectedAt`. For a set rule it's the latest `collectedAt` among the set. It's `null` while locked. `remaining` holds slugs in manifest order (empty for count rules).

- [ ] **Step 1: Failing tests:**
  - MOCK14 (Task 2) dated in list order (day 1..14) gives:
    - m5: got 4, of 5, remaining `["capitol-reef"]`, not unlocked
    - ten: unlocked, with `unlockedAt` = the 10th date
    - q: 14/25
  - Adding capitol-reef → `newlyUnlocked` returns `[m5]`.
  - Removing zion from a state where m5 is unlocked → `newlyUnlocked(before, after)` is `[]`.
  - Re-collecting zion afterwards → returns `[m5]` again.
  - Collecting the 10th park returns `[ten]`. Collecting an 11th returns `[]`.
  - `MILESTONES.find(m => m.id === "b48")!.rule` has 12 slugs, and every milestone slug exists in `PARKS`.
- [ ] **Step 2: Run** `npm test -- milestones` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: milestone rules and progress`

---

### Task 5: Art pipeline, Patch and MilestoneBadge

**Files:**
- Create: `scripts/import-art.ts`, `scripts/build-art-index.ts`, `src/lib/art.ts`, `src/lib/art.test.ts`, `src/components/patch.tsx`, `src/components/patch.test.tsx`, `src/components/milestone-badge.tsx`, `src/components/milestone-badge.test.tsx`, `src/app/icon.svg`, the `public/**` art
- Modify: `package.json` (add `predev`/`prebuild` → `tsx scripts/build-art-index.ts`), `.gitignore` (`src/data/art-index.generated.json`)

**Interfaces:**
- Consumes: `Park`, `Milestone`, `milestoneProgress` result
- Produces:
  - `buildArtIndex(patchFiles: string[], badgeFiles: string[]): { patches: Record<string, string>; badges: Record<string, string> }`. Preference order per slug: webp, jpg, png, svg. Values are public URLs like `/patches/zion.webp`. The `placeholder` key is included.
  - `patchSrc(slug: string): string`, falling back to `/patches/placeholder.webp`, then `/patches/placeholder.svg`
  - `badgeSrc(id: MilestoneId): string | null` (null → icon fallback)
  - `<Patch slug name collected size="sm"|"md"|"lg"|"xl" className? />`. Sizes are 64×77, 100×120, 128×154 and 190×228 px. It renders `role="img"` with `aria-label="{name} National Park patch{collected ? '' : ', not yet collected'}"`.
  - `<MilestoneBadge milestone progress size={number} />`. The art is cropped to a circle with `scale(1.14)`. The SVG ring has `stroke-dasharray` = `got/of × circumference`. Count milestones get a number chip (`n`). Locked badges are grayscale at 0.5 opacity. If there's no art, it falls back to an icon-on-circle.

`import-art.ts` (run once, committed output) converts with sharp:
- `design/generated/test-1/nbp-{zion,glacier,everglades}.png` → `public/patches/{zion,glacier,everglades}.webp` (720px tall, q80)
- `design/generated/support-1/placeholder.png` → `public/patches/placeholder.webp`
- `design/generated/support-1/badge-{id}.png` → `public/badges/{id}.webp` (420px, q82)
- `home-header.png` → `public/art/home-header.webp` (2000px wide)
- `map-texture.png` → `public/art/map-texture.webp` (1400px wide, q70)
- `mark.svg` → `public/brand/mark.svg` and `src/app/icon.svg`
- It also copies `design/patches/placeholder.svg` → `public/patches/placeholder.svg` as the last-resort fallback.

**Visual reference:** `design/canvas/Main.dc.html` (Art kit board). The shield geometry is copied from it: outer polygon `50% 1.25%, 97.5% 12.9%, 97.5% 87.1%, 50% 98.75%, 2.5% 87.1%, 2.5% 12.9%` (white), inner polygon `50% 4.17%, 94% 15%, 94% 85%, 50% 95.8%, 6% 85%, 6% 15%` (art clip), name band from 74% to the bottom with `rgba(24,32,30,0.9)`.

- [ ] **Step 1: Failing tests.**

  `art.test.ts`:
  - `buildArtIndex(["zion.png","zion.webp","placeholder.webp","README.md"], ["m5.webp"])` → patches `{ zion: "/patches/zion.webp", placeholder: "/patches/placeholder.webp" }`, badges `{ m5: "/badges/m5.webp" }`.

  `patch.test.tsx`:
  - The label for an uncollected Zion is "Zion National Park patch, not yet collected".
  - The text "ZION" and "· NATIONAL PARK ·" render.
  - The uncollected wrapper has a style containing `grayscale(1)`.

  `milestone-badge.test.tsx`:
  - m5 with got 4 / of 5 → the ring's dasharray first number ≈ 0.8 × circumference (±1).
  - A count milestone shows the chip "10".
  - A locked badge has the grayscale style.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Run `npm run import:art`, then `npx tsx scripts/build-art-index.ts`. `src/lib/art.ts` imports the generated JSON.
- [ ] **Step 4: Run** `npm test -- art patch milestone-badge` → PASS. Check that `ls public/patches` shows 3 park webps plus the placeholders.
- [ ] **Step 5: Commit** `feat: art pipeline, Patch and MilestoneBadge components`

---

### Task 6: NPS client

**Files:**
- Create: `src/lib/nps/types.ts`, `src/lib/nps/client.ts`, `src/lib/nps/client.test.ts`

**Interfaces:**
- Produces:
  - `type NpsParkDetails = { fullName: string; description: string; url: string; images: { url: string; altText: string; title: string; credit: string }[]; operatingHours: { name: string; description: string }[]; entranceFees: { cost: string; title: string; description: string }[]; activities: string[] }`
  - `type NpsAlert = { id: string; title: string; description: string; category: string; url: string }`
  - `getParkDetails(code: string, opts?: { apiKey?: string; fetchImpl?: typeof fetch }): Promise<NpsParkDetails | null>`. It calls `https://developer.nps.gov/api/v1/parks?parkCode={code}` with header `X-Api-Key`, `next: { revalidate: 86400 }`, and `AbortSignal.timeout(8000)`.
  - `getParkAlerts(code: string, opts?): Promise<NpsAlert[] | null>`. It calls `/alerts?parkCode={code}&limit=20` with `revalidate: 3600`.
  - Both read `process.env.NPS_API_KEY` by default, return `null` without fetching when the key is empty, and return `null` on a network error, non-2xx, or unparseable body. Missing optional fields default to `""`/`[]`. `activities` maps to names.
  - The file starts with `import "server-only"` (add the `server-only` package).

- [ ] **Step 1: Failing tests** (`fetchImpl` mocked; `server-only` mocked via `vi.mock("server-only", () => ({}))`):
  - No key → `null`, and fetch is not called.
  - 200 with one park → the mapped fields, with `activities` as `["Hiking"]`.
  - 200 with `data: []` → `null`.
  - 500 → `null`.
  - fetch rejects (abort) → `null`.
  - A park with no `images` key → `images: []`.
  - Alerts 200 → mapped array. Alerts with `data: []` → `[]` (not null).
  - The request URL contains `parkCode=seki`, and the headers include `X-Api-Key`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: server-only NPS client with caching and safe fallbacks`

---

### Task 7: Map geometry

**Files:**
- Create: `scripts/build-map.ts`, `src/data/map.generated.json`, `src/lib/map.ts`, `src/lib/map.test.ts`
- Modify: `src/data/parks.ts` (`pinOffset` values)

**Interfaces:**
- Consumes: `PARKS`, `STATE_FIPS`
- Produces:
  - `type MapRegionId = "lower48" | "ak" | "hi" | "as" | "vi"`
  - `MAP: { regions: Record<MapRegionId, { viewBox: [number, number]; states: { fips: string; d: string }[] }>; pins: Record<string, { region: MapRegionId; x: number; y: number; ax: number; ay: number }> }`. `(ax, ay)` is the true projected point; `(x, y)` includes `pinOffset`.
  - `pinRegion(park: Park): MapRegionId`: AK → ak, HI → hi, AS → as, VI → vi, else lower48.

Projection decision (the spec leaves projection to the builder): use one projection per region instead of a single composite, so each region is its own SVG and phones can stack the insets.
- lower48: `geoAlbers()` fitted to the lower-48 features, viewBox 960×600
- ak: `geoConicEqualArea().rotate([154, 0]).parallels([55, 65])`, 300×220
- hi: `geoMercator()` fitted to Hawaii, 220×150
- as and vi: `geoMercator()` fitted to each, 160×110

Each uses `fitExtent` with 8px padding. The source is `us-atlas/states-10m.json` (`topojson-client` `feature`). The script throws if FIPS "60" or "78" is missing. If they are missing, add Natural Earth admin-1 for those two instead. Round coordinates to 1 decimal.

- [ ] **Step 1: Failing tests** in `src/lib/map.test.ts`:
  - `Object.keys(MAP.pins).length === 63`.
  - Each region has ≥1 state path.
  - `MAP.regions.as.states.some(s => s.fips === "60")` and the vi equivalent with "78".
  - Every pin is inside its region's viewBox.
  - Within each region, every pair of pins `(x, y)` is at least 16 units apart (this test drives the `pinOffset` tuning).
  - Every pin with an offset has a leader length `hypot(x-ax, y-ay)` ≤ 40.
- [ ] **Step 2: Run** `npm run gen:map && npm test -- map` → FAIL on the distance test.
- [ ] **Step 3: Tune `pinOffset`** in `parks.ts` for the crowded clusters (Utah 5, Sequoia/Kings Canyon, Colorado 4, South Dakota 2, south Florida 3, and any other pair the test reports). Re-run `npm run gen:map`.
- [ ] **Step 4: Run** `npm test -- map` → PASS.
- [ ] **Step 5: Commit** `feat: precomputed map geometry with tuned pin offsets`

---

### Task 8: App shell, navigation and theme

**Files:**
- Create: `src/components/app-header.tsx`, `src/components/mobile-tab-bar.tsx`, `src/components/theme-provider.tsx`, `src/components/app-shell.test.tsx`
- Modify: `src/app/layout.tsx`, `src/app/page.tsx` (placeholder heading), `src/app/collection/page.tsx` (placeholder)

**Interfaces:**
- Consumes: `CollectionProvider`
- Produces: the layout wraps the children in `ThemeProvider` (next-themes, `attribute="class"`, default `system`) → `CollectionProvider` → `CelebrationProvider` (a stub until Task 9). Root `metadata`: `title: { default: "Parks Collector", template: "%s · Parks Collector" }`, `robots: { index: false, follow: false }`. Also `src/app/robots.ts` returning `{ rules: { userAgent: "*", disallow: "/" } }`.

**Visual reference:** the header and nav in `design/canvas/Home.dc.html`, and the top bar plus bottom tab bar in `design/canvas/MobileHome.dc.html`. The mockups show a "Backup" button; it was dropped (owner's decision), so don't build it.

Header (≥md): mark + "PARKS COLLECTOR" (Oswald) on the left. On the right: a Map/Collection pill nav (active pill `bg-primary text-white`, `aria-current="page"`) and an overflow `DropdownMenu` (`aria-label="More"`) holding only Appearance (Light/Dark/System radio items). Under md, the pill nav is hidden and the mark, wordmark and "More" menu stay. `MobileTabBar`: fixed bottom, `md:hidden`, 84px tall with safe-area padding, two links (Map, Collection) with icons and `aria-current="page"` on the active one. The main content gets `pb-24 md:pb-0`.

- [ ] **Step 1: Failing tests** (`app-shell.test.tsx`, `next/navigation` `usePathname` mocked):
  - On `/collection`, the header's Collection link and the tab bar's Collection link both have `aria-current="page"`, and Map has none.
  - On `/parks/zion`, neither link is current.
  - Opening "More" shows Light, Dark and System. Choosing Dark calls next-themes `setTheme("dark")` (mock `useTheme`).
  - `robots()` from `src/app/robots.ts` returns `disallow: "/"`, and the layout's exported `metadata.robots` has `index: false`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS. `npm run dev`: at 1280px the header pills show. At 390px the bottom tab bar shows and the pills are hidden.
- [ ] **Step 5: Commit** `feat: app shell, mobile tab bar, theme`

---

### Task 9: Collect action and celebration

**Files:**
- Create: `src/components/celebration/celebration-context.tsx`, `src/components/celebration/celebration-dialog.tsx`, `src/components/celebration/celebration.test.tsx`
- Modify: `src/app/layout.tsx` (real provider)

**Interfaces:**
- Consumes: `useCollection`, `newlyUnlocked`, `newlyCompletedStates`, `Patch`, `MilestoneBadge`, `STATE_NAMES`
- Produces:
  - `type CelebrationStep = { kind: "park"; slug: string; collectedAt: string } | { kind: "milestone"; id: MilestoneId } | { kind: "state"; code: string }`
  - `useCollectAction(): { toggle(slug: string): void; isCollected(slug: string): boolean }`. `toggle` reads `store.getSnapshot()` before and after `setCollected` (passing `new Set(Object.keys(data.parks))` to the state helpers). When collecting, it queues `[park, ...milestones (MILESTONES order), ...states (alphabetical)]`. Un-collecting queues nothing.
  - `CelebrationDialog` (visual reference: `design/canvas/Celebrate.dc.html`): a shadcn `Dialog` showing the head of the queue.
    - park step: eyebrow "Patch collected", `<Patch size="xl" collected>`, title "{name} National Park", sub "Collected · {Nov 14, 2026} · park {count} of 63"
    - milestone step: eyebrow "Milestone unlocked", the badge at 180px, `name`, `howTo`
    - state step: eyebrow "State complete", the title "{State name}", sub "Every national park in {State name} collected"
    - The button reads "Continue" when more steps follow and "Done" on the last step. It advances the queue, and closing the dialog clears it.
    - Motion: the patch animates scale 0.6→1 and grayscale 1→0 over 500ms. `canvas-confetti` fires once per open in the palette colors, only when `matchMedia("(prefers-reduced-motion: reduce)")` doesn't match.
  - Changes from another tab (`storage` events) never queue anything, because only `toggle` queues.

- [ ] **Step 1: Failing tests** (`celebration.test.tsx`, with an in-memory store seeded with arches, bryce-canyon, canyonlands, zion; `canvas-confetti` mocked):
  - `toggle("capitol-reef")` → the dialog shows "Capitol Reef National Park". Continue → "Mighty 5". Continue → "Utah". Done → the dialog closes.
  - `toggle("zion")` on a collected park → no dialog.
  - With reduced motion matched, confetti isn't called. Without it, confetti is called once.
  - A store change made directly via `store.setCollected` (simulating another tab) shows no dialog.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: collect action with celebration queue`

---

### Task 10: Map UI, park card, search

**Files:**
- Create: `src/components/map/{us-map,map-pin,park-card,park-search}.tsx`, `src/components/map/map.test.tsx`, `src/hooks/use-is-desktop.ts`

**Interfaces:**
- Consumes: `MAP`, `PARKS`, `useCollectAction`, `completedStates`, `Patch`, `STATE_FIPS`
- Produces:
  - Visual reference: the map section and park card in `design/canvas/Home.dc.html`, the bottom sheet in `design/canvas/MobileHome.dc.html`, and the outline/pin look in `design/map-mockup.svg` (style only; geometry comes from Task 7).
  - `<USMap />` (client). It renders five `<svg>` regions (states as `<path>`; fill `var(--state-complete)` when the state code's FIPS is in `completedStates`, otherwise the sand fill; thin border) plus the `map-texture.webp` overlay (`mix-blend-multiply`, opacity 0.55). Pins are absolutely positioned `<MapPin>` buttons at `left: x/vbW%`, `top: y/vbH%`, with a leader `<line>` from (ax, ay) when offset.
  - Layout: ≥lg, the lower-48 fills the width, AK + HI sit bottom-left and AS + VI bottom-right over the ocean area (as in the Home board). Under lg, the lower-48 is full width with a 2×2 inset grid below. Each inset gets a small uppercase label (ALASKA, HAWAIʻI, AMERICAN SAMOA, VIRGIN ISLANDS).
  - `<MapPin park collected onSelect />`: a 14px dot (orange `#e0782f` with a white stroke when collected; white with a `#7d7568` stroke otherwise) inside a 44px transparent button. `aria-label="{name} National Park, collected|not yet collected"`. A Tooltip shows the name.
  - `<ParkCardContent slug />`: patch sm, name, "{State names} · Est. {year}", a Collect/✓ Collected toggle (`aria-pressed`), and a "View park →" link to `/parks/{slug}`.
  - `<ResponsiveParkCard slug open onOpenChange anchor? />`: a Popover anchored to the pin when `useIsDesktop()` (`matchMedia("(min-width: 768px)")`), otherwise a Drawer.
  - `<ParkSearch onPick(slug) />`: a shadcn Command in a popover-style input "Find a park by name or state". It matches names and state names/codes case-insensitively and shows a patch thumbnail plus state in each row.
  - The map legend shows Collected / Not yet / State complete.

- [ ] **Step 1: Failing tests** (`map.test.tsx`, matchMedia mocked to desktop):
  - It renders 63 buttons whose labels end in "National Park, …".
  - Clicking the Zion pin opens a card with "Zion National Park" and a "Collect" button. Clicking Collect → the pin label becomes "…, collected".
  - Search: typing "utah" lists 5 parks. Picking "Arches" opens the Arches card.
  - With all 5 Utah parks collected, the Utah path (`data-fips="49"`) has the state-complete fill.
  - matchMedia set to mobile → the card renders inside the drawer (`role="dialog"`) instead of a popover.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: interactive map with pins, park card, search`

---

### Task 11: Home page

**Files:**
- Create: `src/components/home/{home-hero,next-milestone,recently-collected}.tsx`, `src/components/home/home.test.tsx`
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `useCollection`, `statesWithParks`, `completedStates`, `MILESTONES`, `milestoneProgress`, `MilestoneBadge`, `Patch`, `ParkSearch`, `USMap`
- Produces:
  - `HomeHero`: `home-header.webp` as a cover background, with a left-to-right cream gradient (0.95 → 0 by 58%). It shows "YOUR COLLECTION", "{n} / 63 parks collected", "{k} / 32 states completed", a progress bar (`role="progressbar"`, `aria-valuenow`), and `NextMilestone`. Under md the art is a shorter banner above the stats.
  - `pickNextMilestone(data): Milestone | null`: among locked milestones, the one with the highest `got/of`. Ties go to MILESTONES order. It's `null` when all are unlocked. `NextMilestone` renders a badge at 56px, "{name} · {got} of {of}", and "{first remaining park name} to go" for set rules or "{of-got} parks to go" for counts. It links to `/collection`.
  - `RecentlyCollected`: up to 8 collected parks sorted by `collectedAt` descending, as md patches linking to the park page, plus "See all patches →". Empty state: "Collect your first park from the map or search."
  - The page order is HomeHero, ParkSearch with the legend row, USMap, then RecentlyCollected.

- [ ] **Step 1: Failing tests** (`home.test.tsx`):
  - `pickNextMilestone(MOCK14)` is m5.
  - With MOCK14 the hero shows "14", "/ 63", "4" and "/ 32".
  - RecentlyCollected orders zion first when zion has the newest `collectedAt`.
  - An empty collection shows the empty-state text, and `pickNextMilestone` → first.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS. `npm run dev`, then compare against `design/canvas/Home.dc.html` at 1440px and `design/canvas/MobileHome.dc.html` at 390px.
- [ ] **Step 5: Commit** `feat: home page`

---

### Task 12: Collection page

**Files:**
- Create: `src/components/collection/{milestone-grid,milestone-detail,collection-controls,patch-grid}.tsx`, `src/components/collection/collection.test.tsx`
- Modify: `src/app/collection/page.tsx`

**Interfaces:**
- Consumes: `useCollection`, `useCollectAction`, `MILESTONES`, `milestoneProgress`, `MilestoneBadge`, `Patch`, `parksByRegion`, `PARKS`
- Produces:
  - `type GroupBy = "az" | "region" | "recent"`, `type Show = "all" | "collected" | "not"`
  - `groupParks(data: CollectionData, groupBy: GroupBy, show: Show): { title: string | null; progress: string | null; parks: Park[] }[]`
    - az: one untitled section sorted by name
    - region: REGIONS order, titled with label and "{got} of {total}", with empty sections omitted
    - recent: "Collected, newest first" (by `collectedAt` desc) and then "Not yet collected" (A–Z)
    - `show` filters within sections
  - The page shows a "{n} of 63 patches" heading, then MilestoneGrid (8 `MilestoneBadge`s at 112px as buttons) and MilestoneDetail (Dialog ≥md, Drawer <md). The detail shows the badge at 150px with its ring, name, `howTo`, and either "Unlocked {date}" or "{got} of {of} collected" plus "Still to go" chips linking to up to 8 remaining parks and "+N more". Below that, CollectionControls holds two `ToggleGroup`s ("Group by": A–Z / Region / Recent; "Show": All 63 / Collected / Not yet). PatchGrid uses `grid-cols-[repeat(auto-fill,minmax(136px,1fr))]` with lg patches and a Collect/✓ Collected button under each (via `useCollectAction`, so celebrations fire).
  - The group and show selections persist in the URL query (`?group=region&show=not`), so a reload keeps them. The default is az/all.

- [ ] **Step 1: Failing tests:**
  - `groupParks(MOCK14, "region", "all")` → 8 sections, with the Southwest progress "5 of 12" and Pacific West "5 of 14".
  - `groupParks(MOCK14, "region", "collected")` omits Alaska, Midwest & Plains and Islands (5 sections).
  - `groupParks(MOCK14, "recent", "all")[0].parks[0].slug === "zion"` (when dated in list order).
  - Clicking the Mighty 5 badge opens the detail with "4 of 5 collected" and a "Capitol Reef" link.
  - Clicking Collect under Capitol Reef shows the celebration (the Task 9 dialog text).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS. Compare against `design/canvas/Collection.dc.html` (1440px) and `design/canvas/MobileCollection.dc.html` (390px). The Collection board's script also has the region membership and milestone copy used here.
- [ ] **Step 5: Commit** `feat: collection page with grouping, milestones and detail`

---

### Task 13: Park page

**Files:**
- Create: `src/app/parks/[slug]/page.tsx`, `src/app/parks/[slug]/not-found.tsx`, `src/components/park/{park-header,park-live-sections,sticky-collect-bar}.tsx`, `src/components/park/park.test.tsx`

**Interfaces:**
- Consumes: `getPark`, `PARKS`, `getParkDetails`, `getParkAlerts`, `useCollectAction`, `Patch`, `STATE_NAMES`, `REGIONS`
- Produces:
  - `generateStaticParams()` returns the 63 slugs. `dynamicParams = false` (unknown slug → 404). `generateMetadata` sets `title: "{name} National Park"` (the root template appends " · Parks Collector").
  - `ParkHeader` (client): patch xl, the state names in uppercase, "{name} National Park" in Oswald, "Established {year} · {acres formatted with commas} acres · {region label}", the Collect toggle (≥md only), and links "nps.gov ↗" (the NPS details `url` when available, else `https://www.nps.gov/{npsParkCode}/`) and "Open in Google Maps ↗" (`https://www.google.com/maps/search/?api=1&query={name} National Park`).
  - `ParkLiveSections` (async server component, wrapped in `<Suspense>` with a skeleton): it calls both NPS functions with `npsParkCode` in parallel.
    - **Alerts:** shown only when alerts is a non-empty array, styled warning (`category` "Park Closure"/"Danger") or info.
    - **About:** the description plus up to 3 `next/image` NPS images with alt text.
    - **Sidebar:** Hours (the first `operatingHours.description`), Entrance fee (the first fee, "$cost · title"), and Activities chips (up to 8).
    - If details are null: a single quiet note "Live park info is unavailable right now. Your collection is unaffected." Alerts and details fail independently.
  - `StickyCollectBar` (client, `md:hidden`): fixed above the tab bar (bottom 84px), with the full-width Collect toggle and an icon link to nps.gov (`aria-label="Open on nps.gov"`).

- [ ] **Step 1: Failing tests** (`park.test.tsx`, NPS functions mocked):
  - Details null and alerts null → the unavailable note shows, and the header still shows "Zion National Park" and "Established 1919".
  - Details present and alerts `[]` → no Alerts heading, the About text shows, and "Hiking" appears.
  - One "Park Closure" alert → the heading "Current alerts" and the alert title.
  - Kings Canyon and Sequoia both call `getParkDetails("seki")`.
  - `generateStaticParams()` length is 63.
  - `not-found.tsx` renders "Park not found" and a link to `/` labelled "Back to the map".
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS. With `NPS_API_KEY` set in `.env.local`, `npm run dev` and open `/parks/zion`: live data shows. Remove the key: the note shows. Compare against `design/canvas/Park.dc.html` (1440px) and `design/canvas/MobilePark.dc.html` (390px).
- [ ] **Step 5: Commit** `feat: park page with live NPS sections`

---

### Task 14: Containers and deployment

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `compose.yaml`, `.github/workflows/deploy.yml`, `deploy/national-parks-collector.docker-compose.yml`, `deploy/README.md`

**Interfaces:** none (infrastructure).

- `Dockerfile` stages, all `node:24-alpine`:
  - `deps`: `npm ci`
  - `dev`: copies deps; `CMD ["npm","run","dev","--","-H","0.0.0.0"]`
  - `build`: `npm run build` (runs `prebuild`)
  - `runner`: `NODE_ENV=production`, user `nextjs` (uid 1001), copies `.next/standalone`, `.next/static` and `public`; `EXPOSE 3000`; `ENV PORT=3000 HOSTNAME=0.0.0.0`; `CMD ["node","server.js"]`
  - No `ARG` or `ENV` for `NPS_API_KEY` anywhere.
- `.dockerignore`: `node_modules`, `.next`, `.git`, `.env*`, `design`, `docs`, `e2e`, `playwright-report`.
- `compose.yaml` (local dev): service `web`, `build: { context: ., target: dev }`, `ports: ["3000:3000"]`, `volumes: [".:/app", "/app/node_modules", "/app/.next"]`, `env_file: .env.local`, `environment: WATCHPACK_POLLING: "true"`.
- `deploy.yml`: copy the owner's portfolio workflow exactly (trigger: push to main; permissions `contents: read`, `packages: write`; `actions/checkout@v4` → `docker/login-action@v3` (ghcr, `github.actor`, `GITHUB_TOKEN`) → `docker/build-push-action@v6` (`context: .`, `target: runner`, `push: true`, tags `ghcr.io/bakadev/national-parks-collector:latest`) → `appleboy/ssh-action@v1.1.0` with `VPS_HOST`/`VPS_USER`/`VPS_SSH_KEY` running `cd /opt/docker/national-parks-collector`, `docker compose pull`, `docker compose up -d`, `docker image prune -f`). Add a `test` job (`npm ci && npm test && npm run lint`) that `build-and-deploy` `needs`.
- `deploy/national-parks-collector.docker-compose.yml`: image `ghcr.io/bakadev/national-parks-collector:latest`, `container_name: national-parks-collector`, `restart: unless-stopped`, `env_file: .env`, networks `proxy` (external: true), no `ports`.
- `deploy/README.md` (short): copy the compose file to the VPS as `/opt/docker/national-parks-collector/docker-compose.yml` (and into the owner's local `vps/` folder for safekeeping), create `.env` there with `NPS_API_KEY=…`, add the GitHub secrets, and add an Nginx Proxy Manager proxy host for the owner's chosen domain (placeholder `<your-domain>`) forwarding to `national-parks-collector:3000` with SSL. Cover both package visibilities: if the GHCR package is **public**, nothing extra is needed. If it's **private**, run `docker login ghcr.io -u <github-user>` once on the VPS with a classic PAT that has `read:packages`.

- [ ] **Step 1: Verify the prod image locally**

```bash
docker build --target runner -t npc:test .
docker run --rm -d -p 3001:3000 --name npc-test -e NPS_API_KEY="$(grep NPS_API_KEY .env.local | cut -d= -f2)" npc:test
curl -sf http://localhost:3001/ | grep -o "PARKS COLLECTOR" | head -1
curl -sf http://localhost:3001/parks/zion | grep -o "Zion National Park" | head -1
docker run --rm npc:test sh -c 'env | grep -c NPS_API_KEY || true'   # expect 0 (not baked in)
docker stop npc-test
```
Expected: both greps print a match, and the last command prints `0`.

- [ ] **Step 2: Verify the dev container** with `docker compose up --build`. Open http://localhost:3000, edit `src/app/page.tsx`, and confirm hot reload. Then `docker compose down`.
- [ ] **Step 3: Validate the workflow YAML:** `npx --yes @action-validator/cli .github/workflows/deploy.yml` (or `actionlint` if installed) → no errors.
- [ ] **Step 4: Commit** `chore: Docker dev/prod images and GHCR deploy workflow`

Don't push or create the GitHub repo. The owner does that and adds the secrets.

---

### Task 15: End-to-end smoke tests

**Files:**
- Create: `playwright.config.ts`, `e2e/collect.spec.ts`

**Interfaces:** Consumes the whole app.

`playwright.config.ts` runs `webServer: { command: "npm run build && npm start", port: 3000, env: { NPS_API_KEY: "" } }` with projects for Desktop Chrome (1440×900) and Pixel 7.

- [ ] **Step 1: Write the specs** in `e2e/collect.spec.ts`:
  - **desktop:** open `/`, the hero shows "0 / 63". Search "zion" → pick → Collect. The celebration "Zion National Park" appears; Done. The hero shows "1 / 63", and the Zion pin label says "collected". Reload → still "1 / 63". Go to `/collection`, where the Zion button reads "✓ Collected". Go to `/parks/zion`, which shows "Live park info is unavailable" (no key) and "✓ Collected".
  - **mobile:** the bottom tab bar is visible and the header pills aren't. On `/parks/zion` the sticky Collect bar is visible. The park card opens as a drawer.
  - **resilience:** `page.addInitScript(() => localStorage.setItem("parks-collector:v1", "{oops"))`. Then `/` renders "0 / 63" with no error overlay.
  - **hydration:** collect a park, reload, and assert no console message contains "Hydration".
  - **bad URLs:** `/parks/zoin` and `/parks/ZION` return status 404 and show "Park not found" with a working "Back to the map" link.
- [ ] **Step 2: Run** `npx playwright install chromium && npm run test:e2e` → all pass.
- [ ] **Step 3: Run the full suite:** `npm test && npm run lint && npm run build` → all green.
- [ ] **Step 4: Commit** `test: e2e smoke for collect flow, mobile layout, resilience`

---

## Not in this plan (by design)

- Generating the remaining 60 park patches. That's a content task the owner triggers, using the recipe in the spec. Drop the files into `public/patches/` and redeploy.
- Postgres, accounts, sharing, and the memories view (the `CollectionStore` interface is the seam for these).
- Creating the GitHub repo, adding secrets, and the VPS/NPM proxy setup (`deploy/README.md` documents them).
