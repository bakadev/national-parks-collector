# Handoff: National Parks Collector

You're picking up a project that was **designed in another session**. The design is approved and the build plan is written, but **no app code exists yet**. This page tells you what to read, what's already decided, and how to work. You won't have the earlier conversation, so everything you need is in this repo.

## Status (2026-11-14)

| Item | State |
|---|---|
| Design spec | ✅ Approved by the owner: `docs/superpowers/specs/2026-11-14-national-parks-collector-design.md` |
| Visual mockups | ✅ Approved. Sources in `design/canvas/` (read `design/canvas/README.md`) |
| Art | ✅ Logo, 8 badges, placeholder, home header, map texture, and 3 park patches (Zion, Glacier, Everglades) in `design/generated/`. ⏳ The 60 other patches are the owner's job later; prompts are in `design/art-prompts.md` |
| Build plan | ✅ `docs/superpowers/plans/2026-11-14-national-parks-collector.md`: 15 tasks |
| Code / git repo | ❌ Not started. Task 1 runs `git init` |

## Read in this order

1. **This file.**
2. **The plan.** It's your work order. Every task lists files, interfaces, tests, and the exact values to use.
3. **The spec.** The plan argues from it. Where the plan says "per spec", the spec is the authority.
4. **`design/canvas/README.md`**, then the board for whatever UI you're building. The boards are HTML with inline styles: copy sizes, colors, copy and layout from them.
5. `design/art-prompts.md`, only if you touch art.

## Decisions already made: don't reopen these

- Scope is the **63 designated National Parks** only. A park is either collected or not, with one checkmark.
- Optional visit details ("memories": dates, notes, photos) are **later**, not v1, and never affect collected status.
- Single user, **no sign-in**. Storage is **localStorage now, Postgres later**, behind the `CollectionStore` interface. localStorage is a short-lived POC: there is **no backup, export or import feature**, so don't add one. The mockups' "Backup" button is dropped.
- **Stylized illustrated map** from real `us-atlas` geography, not a zoomable tile map. Insets for AK, HI, American Samoa and the Virgin Islands. A state whose parks are all collected shows its featured park's art, toned into the map, when that art exists (large lower-48 states only); otherwise a hatched "stitched" green with a star badge (owner's call, 2026-11-14, Task 16). "Find a park" search sits above the map.
- **Patch art** is AI-generated vintage poster art (Higgsfield, Nano Banana Pro) with **no text in the images**. The app draws the shield frame, name band and lettering. Missing art falls back to the placeholder.
- Clicking a map pin opens a **park card** with Collect + "View park →". On desktop it's a popover; on phones, a bottom sheet.
- **Collect celebration** dialog, plus milestone and state-complete steps. Respects reduced motion. Un-collecting never celebrates.
- **8 milestones:** First park, 10, 25, 50, All 63, Mighty 5, Last Frontier (Alaska 8), Beyond the Lower 48 (12). No "want to go" list.
- On phones: a **bottom tab bar** (Map, Collection), a **sticky Collect bar** on the park page, and a milestone detail sheet. The collection page groups by **A–Z, Region or Recent**.
- **Name:** "Parks Collector". The site is **not indexed** (noindex + `robots.txt` disallow) until the owner chooses to share it. The domain and repo visibility are set by the owner at deploy.
- **Fonts:** Oswald + Inter. **Palette:** see the plan's Global Constraints. Light and dark mode.
- **Deploy:** follows the owner's VPS guide; see `docs/deployment.md`. Docker standalone image → GHCR (`ghcr.io/bakadev/national-parks-collector`, tags `latest` and the commit SHA) via GitHub Actions on push to `main` (tests and lint first), then SSH to the VPS `docker compose pull && up -d`. Compose file `docker-compose.prod.yml` (container `national-parks-collector-app`, external `proxy` network, no published ports, `/api/health` healthcheck), served at `https://parks.bakadev.cloud` through Nginx Proxy Manager. `NPS_API_KEY` comes from a `.env` on the VPS.
- Dev also runs in Docker (`compose.yaml` dev target with hot reload; `docker compose up --build`, or `NPC_PORT=3100 docker compose up --build` when host port 3000 is taken; `.env.local` is optional). Running natively with `npm run dev` is fine too.

Where the spec says "left to the builder", the plan has already made the call. Follow the plan.

## Environment

- **NPS API key:** `.env.local` at the repo root holds `NPS_API_KEY` on the owner's machine (gitignored). If you're in a fresh checkout without it, the app must still work (that's a requirement). Ask the owner for the key only when you need to verify live NPS data (Task 13). Never print it, commit it, or put it in a `NEXT_PUBLIC_` variable.
- **Tools:** Node 24 LTS, npm, Docker. Task 2 needs network access to `developer.nps.gov` (park coordinates) and Wikipedia (established year and acreage). Task 7 needs npm to install `us-atlas`.
- **Not needed:** Higgsfield, the design canvas, Context7, Figma. Everything is in the repo. Library versions may have moved since the plan was written (Next.js, Tailwind v4, shadcn CLI). Check their current docs when a command or API in the plan doesn't match.

## How to work

- Do tasks **in order**. Each one depends on names the earlier tasks define; the **Interfaces** block is the contract.
- Work **test-first** as each task's steps say. Run the stated command, see it fail, implement, see it pass.
- **Commit after every task** with the message given. Keep `.env.local` out of git; check `git status` before the first commit.
- If you have the superpowers skills, use `superpowers:subagent-driven-development` or `superpowers:executing-plans` as the plan header says. If not, just follow the checkboxes.
- Visual work (Tasks 8–13): compare against the matching board in `design/canvas/` at 1440px and 390px before committing.
- When the plan and reality disagree (a package API changed, a test value is wrong), fix it in the smallest way that keeps the spec's intent. Note the change in the commit message and at the bottom of this file under **Deviations log**.

## Don't do these without the owner

- Create or push to a GitHub repo, add secrets, or touch the VPS. `docs/deployment.md` documents those steps for the owner.
- Generate art or spend credits on any service.
- Add features outside the spec: accounts, sharing, trip planning, other NPS units.
- Change the visual direction (fonts, palette, patch frame).

## Owner's existing setup (for reference)

The deploy pattern copies the owner's portfolio site. On the owner's machine those files sit next to this repo: `../portfolio/.github/workflows/deploy.yml` and `../vps/portfolio.docker-compose.yml`. The plan's Task 14 has their full content, so you don't need them.

## Deviations log

_(Append entries as you go: date, task, what changed, why.)_

- **2026-11-14, Task 1.** `create-next-app` 16.4 now defaults to Turbopack and Cache Components. The app runs on **webpack** (`next dev/build --webpack`, Tailwind through `@tailwindcss/postcss`) with **Cache Components off**, because the plan's caching (`fetch` revalidate) and `dynamicParams = false` depend on the older model.
- **2026-11-14, Task 1.** `@vitejs/plugin-react` is pinned to `^5` (v6 needs `--legacy-peer-deps` next to shadcn's dependencies). The Vitest config is `vitest.config.mts`. Added `.nvmrc` (24), `engines.node >=24`, and a wider `.env*` ignore.
- **2026-11-14, Task 2.** The NPS API was returning 503s, so park coordinates come from Wikipedia's national parks table (mostly 2-decimal precision), as the plan allows.
- **2026-11-14, planned.** Task 5 also runs the art-index script in a `pretest` hook, since tests import the generated file.
- **2026-11-14, Task 5.** `buildArtIndex` lives in `src/lib/art-index.ts` (no Node APIs) and `src/lib/art.ts` re-exports it, so the index script can run before the generated JSON exists. Patch band: names that won't fit on one line at ~70% of the board's 19px break onto two lines at a space or dash, and the band then starts at 68% instead of 74%, so the "· NATIONAL PARK ·" line stays clear of the shield point. The band content also sits higher than the board's 11px top padding (6px at xl) for the same reason. `sm` patches drop the "· NATIONAL PARK ·" line.
- **2026-11-14, Task 5.** `src/data/art-index.generated.json` is committed, not gitignored, so a fresh clone can lint, typecheck and test; the `predev`/`prebuild`/`pretest` hooks still regenerate it when art is added.
- **2026-11-14, Task 13 (done).** Added a root `src/app/not-found.tsx` with the same "Park not found" content (shared `src/components/park/park-not-found.tsx`), because `dynamicParams = false` sends unknown slugs to the root not-found page. Every unknown URL returns 404 inside the app shell.
- **2026-11-14, planned (owner's call).** Task 14 builds and verifies the Docker images locally only. `.github/workflows/deploy.yml` and `deploy/*` are deferred until the owner asks for deploy work. No remote, no pushes.
- **2026-11-14, Task 8.** Tokens: `--accent`/`--accent-foreground` are now shadcn's neutral hover/focus pair (warm `#ece6d9` light, `#263a33` dark; same for `--sidebar-accent`), because shadcn menus and ghost buttons use `bg-accent` and were highlighting solid orange. The brand orange is its own token, `--sunset` (`#e0782f`, Tailwind `sunset`), next to the existing `--accent-text`; the milestone ring now strokes `var(--sunset)`. Use `sunset`/`accent-text` for intentional orange, never `accent`.
- **2026-11-14, Task 8.** Shell details beyond the boards: nav pills are 44px tall (board: 40px) with the header padding cut to 14px so the header stays 72px; the desktop header gets the same borderless "More" (ellipsis) button as the phone board, holding only Appearance (Light/Dark/System). In dark mode the active pill uses `text-primary-foreground` (dark ink) instead of white, since white on the dark-theme primary `#4f9a77` is only ~3.4:1. The Map/Collection matching lives in `src/components/nav-items.ts`. The tab bar uses the board's own icon paths.
- **2026-11-14, Task 9.** `CelebrationStep`'s park step also carries `count` (known parks collected right after the action), captured in `toggle`, so "park {count} of 63" stays right when two collects queue up inside the same millisecond. Newly completed states are queued in alphabetical order of state *name*. The celebration keyframes (`patch-stamp`, `celebrate-rise`, `celebrate-fade`) live in `globals.css`. The dialog adds a ghost close button (not on the board) and keeps its visual area at the xl patch height (228px) so its size doesn't jump between steps. The state step (not on the board) shows the postal code on a `--state-complete` medallion with a check chip, in the milestone badge's language. Confetti draws on a canvas inside the dialog, behind the patch, like the board's confetti zone.
- **2026-11-14, Task 10.** Map: `USMap` takes optional controlled `selected`/`onSelectedChange` so the home page can open a card from `ParkSearch.onPick`; `MapLegend` lives in `src/components/map/map-legend.tsx`. Map colors are tokens (`--map-water`, `--map-land`, `--map-border`, `--map-inset*`, `--map-pin*`, `--map-search*`, `--map-texture-opacity`) with dark equivalents. The pin dot is `clamp(7px, 1.15cqw, 14px)` (14px on wide desktop, ~7px on a 390px phone) so dense clusters don't merge; the 44px hit area stays. Pin buttons have no z-index/transform so every dot (z 2) beats a neighbour's overlapping hit area. Collecting from the card closes the card first, then the celebration opens; focus returns to the pin (or the search input). Search matches word prefixes of name, state names and codes, ignoring case, diacritics, ʻokina and punctuation. The phone sheet uses the `sm` patch (board: 84px) and covers the tab bar with the shadcn drawer's blurred overlay (board: the tab bar stays on top of a tinted overlay).
- **2026-11-14, Task 10 fix 1.** The ≥lg inset rects live in `src/components/map/inset-layout.ts` (AK 18%, HI/AS/VI 11.5–12% wide), and a test checks across 940–1300px map widths that no inset covers a lower-48 pin's 44px hit area or any land. Search ignores "national", "park" and "parks" (a query of only those lists all 63). Map shadows and the idle Collect button come from tokens (`--shadow-map-*`, `--map-card-button`).
- **2026-11-14, Task 11.** Home: the search + map wiring lives in an extra client component, `src/components/home/home-map.tsx` (`page.tsx` stays a server component). A search pick on a phone scrolls the map to the top of the viewport when its top is off-screen or below ~35% of it, so the picked pin shows above the bottom sheet. On phones the hero is the art as a 136px banner, then the board's two stat tiles, the progress bar and the next-milestone card (the phone board shows only the tiles); "Your collection" (the page's `h1`) is visually hidden there, and the map legend moves below the map so search sits right above the map as on the board. Dark hero: the same wash in the dark background colour (`rgba(20,32,28,…)`) and the art at 82% brightness. Count milestones say "1 park to go" (singular) instead of "1 parks to go". The progress bar only animates for changes after load (never from 0 to the stored count). Recently collected uses the `md` patch (100px; board 120px) and the strip and its empty state share a 172px minimum height.
- **2026-11-14, Task 12.** Collection: besides the brief's four components, `group-parks.ts` (pure `groupParks`, query parsing), `collection-heading.tsx` and `collection-patches.tsx` (URL-wired controls + grid inside `<Suspense>`, whose fallback is the default A–Z/all view so the static HTML has all 63 patches). `?group=`/`?show=` are written with `router.replace` (`scroll: false`); defaults are omitted and unknown values fall back to az/all. Phones show the `lg` patch scaled to 100×120 with CSS (no breakpoint JS, so no hydration jump) and the milestone row uses 76px badges (desktop 112px). Unlike the phone board, phone cells also carry the Collect toggle (44px tall; board 36px). Milestone grid is 8 columns at `xl` so the 8 badges stay on one row (the board's auto-fill wraps the 8th). Recent sections show "{n} parks"; the phone "Show" control is chips ("All"), the desktop one a pill track ("All 63"). The milestone detail's Still-to-go list is chips in the dialog and full-width rows in the phone sheet, both capped at 8 with "+N more". Dark-mode pill track: `--muted` with a `#3a5249` selected pill.
- **2026-11-14, Task 13.** Park page: besides the brief's files, `nps-loaders.ts` (React `cache` around the two NPS calls so the header's nps.gov link and the live sections share one request), `nps-link.tsx` (the nps.gov link renders at once with `https://www.nps.gov/{code}/` and switches to the API's `url` when it resolves), `park-links.ts` and `park-not-found.tsx`. Page colours are `--park-*` tokens with dark equivalents. Collect copy follows the app convention ("Collect" / "✓ Collected") instead of the board's "Collect this park". Header facts read "Established {year} · {acres} acres · {region}" (board: sq mi); the phone stat row shows year, acres and a one-word region ("Pacific", "Rockies"…). On phones the header also keeps "Open in Google Maps ↗" (not on the phone board); nps.gov is the sticky bar's icon. The phone state line is plain case as on the phone board (desktop uppercase). The sidebar card sits at the top of its column (board: stretched). Photos show their NPS credit beneath; only `https://www.nps.gov/` images are used. Alerts show all returned (up to 20), with "Live from NPS" beside the heading on desktop. The page also sets `revalidate = 3600`: a keyless build makes no fetch, so without it the 63 pages would keep the "unavailable" note forever.

- **2026-11-14, Task 14.** Deployment follows the owner's VPS guide instead of the plan's `deploy/` files: container `national-parks-collector-app`, compose file `docker-compose.prod.yml` at the repo root (with a 512 MB `mem_limit`), image tags `latest` plus the commit SHA, `GET /api/health` (healthcheck in both the Dockerfile and compose), and the guide at `docs/deployment.md` (subdomain `parks`). `.github/workflows/deploy.yml` has a `test` job the deploy job needs. Images were built and run locally only; nothing was pushed or deployed.
- **2026-11-14, Task 16 (owner-requested, not in the plan).** Complete states follow option E of `.superpowers/explorations/state-fill`: toned park art where the state's featured park (earliest-collected park in it with real art, ties by slug) has a patch, clipped to the state with a cream keyline and a darker border; otherwise the hatched "stitched" green with a star badge. Insets and small states (lower-48 bbox area under 7,000 units: IN, ME, OH, SC, WV among states with parks) always get the stitched green; the placeholder never appears on the map. `scripts/build-map.ts` now writes a `bbox` and a `badge` point per state (badge inside the shape, clear of every pin and leader anchor; `src/lib/geometry.ts`). Logic: `src/lib/state-fills.ts`; crop hints: `src/data/state-art.ts`; drawing: `src/components/map/state-fill.tsx`; tokens `--map-complete-*`, `--map-stitch*`, `--map-badge*`. Not copied from the exploration: its letterpress relief under the land and its stronger texture (0.72), so incomplete states look exactly as before. No fade on completion (the fill previously faded in 700ms). The legend adds "with park art" after "State complete". `--state-complete` stays for the celebration's state medallion.

## Backlog (owner's ideas, not scheduled)

- **Country image reveal (2026-11-14).** A long-term replacement for per-state fills: one custom illustration of the whole country in the patch style. Completing a state reveals that state's piece of the image. Collecting the last of the 63 parks fills in the entire country, including states with no national park, to show the full picture. This avoids choosing between several parks' art in one state, leaves no gaps for states without parks, and removes the problems of neighbouring images not matching and of states too small to show art. It needs one commissioned or generated country-wide image (owner's approval required before generating any art) and would build on the state-fill work in Task 16.
