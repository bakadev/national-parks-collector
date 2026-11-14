# National Parks Collector — Design

_2026-11-14 · status: approved by owner_

## Intent

A personal "passport" for the **63 designated U.S. National Parks**. The owner marks parks they've visited on an illustrated map, and each one is "collected" as a unique patch-style badge. Milestone badges reward progress. Each park has a page with facts plus live info (alerts and closures) from the National Park Service API.

It's single-user with no sign-in for now. The design must leave a clean path to a Postgres backend, accounts and sharing later. It's for admiring and completing a collection, not for planning trips.

## Goals

- See all 63 parks at a glance on a stylized map: collected vs. not yet.
- Mark a park collected with a single checkmark (and un-mark it).
- A collection page of patches: full color when collected, faded when not.
- Milestone badges that unlock automatically from progress.
- A park page with fixed facts and live NPS data (description, photos, hours, fees, activities, current alerts).
- Runs in a Docker container that deploys easily to the owner's VPS.

## Non-goals (v1)

- Accounts, sign-in, sharing, public profiles.
- Visit details (dates, notes, photos, companions). These are planned for a later "memories" view. They will never affect whether a park counts as collected.
- Trip planning, real zoomable maps, directions, "near me".
- Other NPS units (monuments, historic sites, etc.).
- A server database. v1 stores data in the browser.

## Anti-goals (a failure even if it works)

- **Looks like a generic achievement app.** The patch/sticker aesthetic is the point. It should feel special.
- **Uses copyrighted commercial artwork.** The owner's reference images (Vagabond Heart patches and a similar sticker set) set the style only. No art is copied or traced from them.
- **The NPS API key reaches the browser.** All NPS calls are server-side.
- **The collection breaks when the NPS API is down or the key is missing.** Map, collection and badges must work from local data alone.

## Constraints

- Next.js (current version, App Router) + TypeScript + Tailwind + shadcn/ui.
- NPS API (developer.nps.gov), key in `NPS_API_KEY` in `.env.local`, which already exists and is gitignored. The NPS rate limit is about 1,000 requests/hour per key, so responses must be cached.
- Docker: development and production both run in containers. Production deploys to a VPS.
- Storage in v1 is `localStorage`. A move to Postgres is planned.

## Approaches considered

**Storage**
1. **localStorage (chosen for the POC).** No backend and no cost, and each visitor's browser holds its own collection, so nobody else can edit the owner's. Downsides: one device per collection, and it can be wiped by clearing site data. The owner accepts that for the POC: if it works out, it moves to a database quickly, so there's no backup/export feature.
2. Supabase (Postgres + auth + file storage). This was my recommendation. The owner chose to defer it.
3. Plain Postgres (e.g. Neon) + a separate auth library. **This is the stated direction for later.** It runs well alongside the app on the VPS via docker compose.

Owner's decision: localStorage now, Postgres later. v1 hides storage behind an interface so the switch only touches one module.

**Map**
1. **Stylized illustrated SVG map (chosen).** It matches the patch art and shows all 63 parks at once, including insets.
2. Real tile map (MapLibre/Mapbox). Rejected because this isn't a trip-planning tool.

**Patch artwork**
1. Claude draws all 63 as SVGs.
2. The owner generates or commissions art.
3. Swappable per-park images: start with samples and placeholders, then pick an art source.
4. **AI-generated vintage poster art, masked into the patch by the app (chosen).** The owner ran a test of Claude's hand-drawn SVGs against Higgsfield generations from two models, and picked **Nano Banana Pro**'s flat screen-print style. Generating the full set is **deferred** until the owner says go. Until then the app ships the 3 test images (Zion, Glacier, Everglades) plus the placeholder. Swapping art still needs no code change.

## The design

### Pages

| Route | Contents |
|---|---|
| `/` | Stylized map with all 63 pins, a progress counter ("14 / 63"), and a strip of the most recently collected patches. |
| `/collection` | A grid of all 63 patches (collected = full color, uncollected = faded/desaturated) and a milestone badge section. |
| `/parks/[slug]` | The park page (below). |

### Experience details (from the Mobbin review, approved by the owner)

1. **Collect celebration.** Collecting a park opens a centered dialog (shadcn Dialog): the patch animates from faded to full color with a "stamp" scale-in, then the park name, "Collected · {date}", and a **Continue** button, with a light confetti burst. If the same action unlocks a milestone or completes a state, the dialog shows that next as a second step ("Milestone unlocked: Mighty 5"). It respects `prefers-reduced-motion` (fade only, no confetti). Un-collecting a park never celebrates.
2. **Park card is responsive.** Desktop (≥768px): a Popover anchored to the pin. Phones: a bottom sheet (shadcn Drawer) with the same content. Search results open the same card.
3. **Sticky Collect on phones.** On the park page under 768px, a bottom action bar holds the Collect / Collected ✓ button (plus the nps.gov link) so it's always reachable. On desktop it stays in the header card.
4. **Bottom tab bar on phones.** Under 768px the top nav becomes a fixed bottom tab bar: **Map** and **Collection**. The light/dark appearance setting sits in a small menu in the top bar. Desktop keeps the top nav.
5. **Milestone detail sheet.** Tapping any milestone opens a sheet or dialog: badge art, name, how to earn it ("Collect all 5 of Utah's national parks"), progress, and the remaining parks as links ("Capitol Reef →"). Unlocked milestones show the unlock date instead. Unlock dates come from the latest `collectedAt` that completed the rule, computed when needed.
6. **Progress rings.** Locked milestones show a circular progress ring around the faded badge (e.g. 4/5 = 80% arc). Unlocked ones show the full-color badge with a solid ring.
7. **Collection grouping.** The collection page gets a "Group by" control: **A–Z** (default), **Region** (each section shows "Southwest · 6 of 11"), and **Recently collected**. It works alongside the All / Collected / Not yet filter. Regions come from the manifest's `region` field; the builder fixes the region list (e.g. Alaska, Pacific West, Southwest, Rocky Mountains, Midwest, Southeast, Northeast, Islands).
8. **States completed stat.** The home progress block shows a second number, "States completed: 4 of 32", next to "14 / 63". The denominator is the number of states and territories with at least one national park, derived from the manifest: 30 states (Idaho counts through Yellowstone) plus American Samoa and the Virgin Islands.

Not adopted: a "Want to go" list. It would edge toward trip planning, so it stays out of v1.

### Map

- Flat US map drawn in the patch palette. Alaska, Hawaii, American Samoa and the U.S. Virgin Islands appear as insets, so all 63 parks are visible without panning.
- One pin per park, placed from its coordinates: muted when uncollected, full color when collected.
- Hover/focus shows the park name. Click/tap opens a **park card** popover: patch, name and state, a **Collect / Collected ✓** toggle, and a "View park →" link to the park page. This lets you check off several parks without leaving the map (decided by the owner).
- The collection grid has the same Collect toggle on each patch. Collecting from the map card, the grid or the park page all triggers the milestone-unlocked celebration the same way.
- Crowded areas (Utah, California, Colorado) use offset pins with leader lines so none overlap. Pins must be tappable on mobile.
- **Geography:** real data, never generated images. State outlines come from `us-atlas` TopoJSON (US Census boundaries), projected with `d3-composite-projections`' `geoAlbersUsaTerritories`, which places AK, HI, American Samoa and the Virgin Islands as insets. The builder confirms both territories are in the data and falls back to Natural Earth for any that are missing. Paths are computed once on the server (or at build time) and sent as plain SVG, with no mapping library in the client bundle.
- **Pins** are real `<button>`s: keyboard-focusable, with `aria-label` "Zion National Park, collected" and a 44px hit area. Crowded clusters (Utah, Sequoia/Kings Canyon, Colorado, South Dakota, south Florida) use hand-tuned `pinOffset` values in the manifest, with a thin leader line to the true location. `design/map-mockup.svg` has a first pass at these offsets.
- **Style:** sand land, thin state borders, pale water, with `map-texture.webp` (see the generated art inventory) laid on top at low opacity if present. Pins are orange when collected and white with a gray outline when not.
- **States fill in (decided by the owner):** a state takes a soft green tint once every park in it is collected. The fill is derived from the manifest's `state(s)`, never stored. Multi-state parks (Yellowstone: WY/MT/ID; Great Smoky Mountains: TN/NC; Death Valley: CA/NV) count toward each state they list. A newly completed state can use the same celebration as milestones (builder's call whether it's a toast or quieter).
- **"Find a park" search:** a shadcn Command combobox above the map searches all 63 parks by name or state. Picking one opens the same park card, so you can collect quickly on any device, especially phones where clusters are tight.
- **Phones:** the map scales to the screen width, and the insets stack below the lower 48.

### Park page

```
[PATCH]   ZION NATIONAL PARK        Utah
          Est. 1919 · 147,242 acres
          [ ✓ Collected ]            ← toggle
⚠ Alerts (live from NPS)
About · photos · hours · fees · activities
→ nps.gov   → open in Google Maps
```

- The header uses static manifest data. The Collected toggle writes to the store.
- Live sections come from the NPS API: description, images, operating hours, entrance fees, activities (`/parks`) and current alerts/closures (`/alerts`).
- If the key is missing or the API fails, live sections show a quiet "Live park info unavailable" note. Everything else renders normally.

### Park manifest (static data shipped with the app)

One typed file with all 63 parks: `slug`, `name`, `state(s)`, `npsParkCode`, `lat/lng`, `established` (year), `acres`, `region`, and an optional map pin offset.

- **Note:** Sequoia and Kings Canyon are two of the 63 parks but share one NPS park code (`seki`). The manifest maps both to it. Each keeps its own slug, patch and collected state.
- Facts like established year and acreage aren't reliable in the API, so they live here.

### Patches

- **Art vs. frame.** Each park's art file is a text-free, full-bleed scene (portrait, about 4:5). The app draws everything else in one `Patch` component: it clips the art to the shield shape, adds the white die-cut border and the dark name band, and sets the park name and "· NATIONAL PARK ·" in Oswald. Art files never contain text. The approved look is in `design/canvas/Main.dc.html` (Art kit) and `design/canvas/ArtTest.dc.html` (top row).
- **Lookup** is by naming convention, not a manifest field (my call). At build time the app scans `public/patches/` for `{slug}.webp|.jpg|.png|.svg` and uses whichever exists. Parks with no file use `placeholder.svg`, a generic layered landscape behind the same frame. Adding art means dropping in a file and redeploying, with no code edits. The art is baked into the image. A mounted volume isn't worth the complexity for 63 files. Images get resized and compressed for web to roughly 720px tall; the builder decides how (e.g. `next/image`).
- **What ships first:** the 3 Nano Banana Pro test images in `design/generated/test-1/` (`nbp-zion.png`, `nbp-glacier.png`, `nbp-everglades.png`), renamed to `{slug}` and compressed, plus `design/patches/placeholder.svg` for the other 60 parks. The hand-drawn SVGs in `design/patches/` (`zion.svg` etc.) are superseded. Keep them for reference only. `design/map-mockup.svg` is the throwaway mockup map. Its pin layout and offsets are a starting reference, not production code.
- **Generating the rest (deferred, the owner triggers it):** Higgsfield, model `nano_banana_pro`, aspect `4:5`, `1k`, one image per park (about 2 credits each). Prompt = a shared style block + one subject line per park. The style block is the one used in the test: "Vintage mid-century national park travel poster illustration, screen-print style with flat layered color shapes, subtle paper grain, bold simplified forms, warm golden-hour palette of teal, burnt orange, cream, deep forest green and dusky pink, stylized clouds … Keep the main subject in the upper three quarters; the bottom quarter is calm simple foreground … Absolutely no text, letters, words, numbers, logos, signatures or borders. Full bleed." The subject line names the park's signature landmark. This is a content task separate from the app build. The build only needs the drop-in convention.
- **Uncollected state:** grayscale/desaturated and lower opacity via CSS, so each park needs only one image.

### Generated art inventory (approved, generation deferred)

All of these are Higgsfield generations in the same Nano Banana Pro flat screen-print style as the patches, using the shared style block, unless noted. **Status (2026-11-14):** everything except the 63 park patches has been generated (22.25 credits) and is in `design/generated/support-1/`. The folder has the full-size originals plus web copies in `web/`: `placeholder`, `badge-{first,ten,q,f,all,m5,ak,b48}`, `home-header`, `map-texture` and `mark.svg`. The build copies them to the paths below (convert to `.webp`). The badge art includes a cream background outside the circle, and some badges have their own painted ring. The app crops each one to a circle at about 88% (CSS `scale(1.14)` inside a round mask) and draws its own progress ring. The 60 remaining park patches are still for the owner to trigger. The build depends only on the file names below. Until a file exists, the app falls back to the noted default, so the art never blocks the build.

| Asset | File(s) | Notes | Fallback until generated | Est. credits |
|---|---|---|---|---|
| Park patches (63) | `public/patches/{slug}.webp` | See Patches. 3 test images ship first. | `placeholder` | ~130–190 incl. redos |
| Placeholder patch | `public/patches/placeholder.webp` | A generic landscape matching the patch set, no landmark | `design/patches/placeholder.svg` | ~5 |
| Milestone badges (8) | `public/badges/{milestoneId}.webp` (`first`, `ten`, `q`, `f`, `all`, `m5`, `ak`, `b48`) | Round emblems, text-free. The app adds the label and the locked state (grayscale, dashed ring, progress "4 / 5") in CSS. Count badges show the number on the art via an app overlay, not in the image. | the current icon-on-circle badges from the mockup | ~20 |
| Logo / app mark | `public/brand/mark.svg` (+ favicon/app icons derived from it) | Shield-shaped mark. GPT Image 2.6 with SVG output, so it stays vector. The wordmark is set in Oswald by the app, not generated. | the mockup's simple shield mark | ~5 |
| Home header | `public/art/home-header.webp` | A wide panoramic scene behind the progress block, with a calm area where text sits | a flat color band | ~8 |
| Map texture | `public/art/map-texture.webp` | A subtle paper/terrain grain laid under the SVG map at low opacity. Geography always comes from real map data, never from generated images. | none (plain fill) | ~4 |

Later candidates, not in scope: empty-state and 404 illustrations, wide park-page banners (outpaint the patch art), per-park sharing images, an unlock animation.

### Milestone badges

Derived from the collected set, never stored. Unlocking one shows the celebration dialog (see Experience details).

- Count milestones: **First park**, **10**, **25**, **50**, **All 63**.
- Themed sets:
  - **Mighty 5** (Utah): Arches, Bryce Canyon, Canyonlands, Capitol Reef, Zion.
  - **Last Frontier** (all 8 in Alaska): Denali, Gates of the Arctic, Glacier Bay, Katmai, Kenai Fjords, Kobuk Valley, Lake Clark, Wrangell–St. Elias.
  - **Beyond the Lower 48** (all 12): the Alaska 8 + Haleakalā, Hawaiʻi Volcanoes, American Samoa, Virgin Islands.
- Milestones are defined as data (an id, a name, and a rule: either a count or a set of slugs), so more are easy to add.
- Milestone badge art comes from the generated art inventory (above). Until those files exist, use the mockup's icon-on-circle emblems.

### Storage

- A `CollectionStore` interface: read the collected set, set/unset a park, subscribe to changes. v1 implements it with `LocalStorageStore`. A later `ApiStore` (backed by Postgres) replaces it without touching UI code.
- The localStorage value is versioned: `{ version: 1, parks: { [slug]: { collectedAt: ISO string } } }`. My call: `collectedAt` is recorded because the home page's "recently collected" strip needs it, and it's free to keep. It's not a visit date, and the UI never shows it as one.
- The data shape leaves room for a later optional `visits: []` list per park (the memories feature) without a migration.
- **No backup or export/import (owner's decision).** localStorage is a short-lived POC. If the owner keeps the project, it moves to a database, so a backup feature would be thrown away.
- Client rendering must avoid hydration mismatches. Server-rendered HTML shows the "not collected" state and updates once storage is read (e.g. via `useSyncExternalStore`).

### NPS data access

- All NPS calls happen in server code (server components / route handlers) using `NPS_API_KEY`.
- Cached with Next.js revalidation: park details ~24h, alerts ~1h. Builder picks exact values.
- A thin typed client for `/parks?parkCode=` and `/alerts?parkCode=`.

### Containers & deployment

- **Production:** a multi-stage `Dockerfile` that builds Next.js with `output: "standalone"` and runs on a slim Node image as a non-root user on port 3000. `NPS_API_KEY` is passed at runtime as an env var, never baked into the image.
- **Development:** `docker compose` with a dev service that bind-mounts the source and runs `next dev` with hot reload. My call: the owner said "developed in a container", which I've read as day-to-day dev inside Docker. The builder can also make it work outside Docker.
- **Deployment follows the owner's existing pattern** (from their portfolio site: `.github/workflows/deploy.yml` and `vps/portfolio.docker-compose.yml`):
  - The code lives in a GitHub repo. A GitHub Actions workflow runs on every push to `main`: it checks out, logs in to GHCR with `GITHUB_TOKEN`, builds and pushes `ghcr.io/bakadev/national-parks-collector:latest` (`docker/build-push-action`), then SSHes to the VPS (`appleboy/ssh-action`, secrets `VPS_HOST`/`VPS_USER`/`VPS_SSH_KEY`) and runs `cd /opt/docker/national-parks-collector && docker compose pull && docker compose up -d && docker image prune -f`.
  - The image is built on `ubuntu-latest` (amd64), so the Mac's CPU doesn't matter for deploys.
  - The VPS compose file (`national-parks-collector.docker-compose.yml`, kept beside the others in the owner's `vps/` folder) uses the image, `container_name: national-parks-collector`, `restart: unless-stopped`, and the external `proxy` network. It publishes no ports, because the existing reverse proxy on that network (Nginx Proxy Manager, judging by `vps/npm.docker-compose.yml`) routes to the container on port 3000 and handles TLS. `NPS_API_KEY` comes from an `env_file` (`.env`) in `/opt/docker/national-parks-collector/` on the VPS, never from the image or the repo.
  - Later, a Postgres service gets added to this compose file.

### Name and visibility (owner accepted the defaults)

- The site is called **Parks Collector**. The wordmark reads "PARKS COLLECTOR" in Oswald, and page titles follow the pattern "{Page} · Parks Collector".
- The site is public but **not indexed**: `robots` metadata `noindex, nofollow` on every page, plus `robots.txt` disallowing all. Revisit when the owner decides to share it.
- The domain and the repo/image visibility are the owner's to set at deploy time. `deploy/README.md` covers both a public and a private GHCR package.

### Visual design

- Warm outdoor palette taken from the patches: sunset orange/gold, forest green, deep teal, canyon red, and dark navy/charcoal bands. shadcn theme tokens are set to match.
- A bold condensed display face for park names and headings (patch lettering). A clean sans for body text.
- Light and dark mode via shadcn theming.
- A private visual design artifact (mockups of the three pages plus the 3 sample patches) is made before any code. **The owner signed off on it.** It's the visual reference for the build, and its board sources are saved in `design/canvas/` (see the README there).

## Left to the builder

- Exact Next.js and library versions, folder structure and testing approach.
- Map geography source, projection and pin-offset method (see Map).
- Cache durations, error UI details and milestone badge art.
- Which NPS fields to show and in what order inside the park page's live sections.
