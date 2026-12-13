# Richer park page: design

Date: 2026-12-13. Status: draft for the owner's approval.

## Intent

The park page exists to inform and to make people want to go to the park. It shows everything useful the NPS API gives us for that park, presented to entice. It is not where personal collection data lives. Visit dates, the owner's photos and similar things will come later on the collection or share side, so this page needs no room for them.

Today the page fetches `/parks` and uses only the description, three images, the first hours text, the first fee and eight activities. Most of the response is thrown away. This change uses more of it, adds park videos and draws the park's outline.

## Goals

- **When to go.** Show `weatherInfo` as its own section.
- **Photo captions.** Show `images[].caption` under each photo, alongside the credit we already show.
- **Hours.** Use `operatingHours[].standardHours` and `exceptions`:
  - When every day of a set is "All Day" (the usual case), say "Open 24 hours".
  - Otherwise show the week compactly.
  - List any upcoming closure exceptions with their dates.
  - When a park has more than one hours set (Yosemite has the park and Hetch Hetchy), show each by name.
  - Keep the free-text description as the fallback when `standardHours` is missing.
- **Passes.** Show `entrancePasses` as a line under the entrance fee, when present (about a third of parks).
- **Contact.** Show phone, email and mailing address from `contacts` and `addresses` as tidy rows, each with an action: `tel:`, `mailto:`, or a maps link for the address. This follows the DoorDash store-info pattern on Mobbin.
- **Videos.** Add a section from `multimedia/videos`:
  - Show up to 4 videos, with a "More videos on NPS ↗" link.
  - The files are MP4s hosted on www.nps.gov, so they play in the page with a native `<video>` element. Load nothing until the user presses play.
  - Show each video's title and duration, and its credit.
  - Many videos have no `splashImage`, so the card needs a designed placeholder (park colours plus a play icon). Use the splash image when it exists.
  - Use captions when the response gives caption files.
- **More photos.** Add one "More photos on NPS ↗" link, to the park's NPS photo gallery page. Galleries are not rendered, because they repeat the photos already shown.
- **Park outline.** Draw the park's real outline in the header card, beside the patch, next to the acreage, as a filled silhouette in the page's palette.
  - The shapes come from `mapdata/parkboundaries/{code}`.
  - A one-off script fetches all 63 boundaries, simplifies them and projects each to a small SVG path. The results are committed as static data in the repo.
  - So the outline works without the NPS key and never calls NPS at request time.
  - Each outline is scaled to fit its box, so shapes are not to scale with each other.
- **Jump bar (layout C, the owner's pick).** The page stays one long page, ordered to entice first. A row of anchor links sits under the header and sticks to the top while you scroll: About · Videos · When to go · Plan your visit.
  - A link only appears when its section is on the page.
  - Each link points at the section's heading.
  - The current section is highlighted, in the same quiet underline style as the header nav.
  - On phones the bar scrolls sideways if it doesn't fit, and must not collide with the sticky Collect bar at the bottom.

## Page order

1. Back link, then the header card: patch, facts and the new outline.
2. Jump bar.
3. Current alerts (unchanged).
4. About: description, then photos with captions and credits, then "More photos on NPS ↗".
5. Videos.
6. When to go and Plan your visit, side by side on desktop and stacked on phones. Plan your visit is the existing sidebar, grown into: Hours, Entrance fee and passes, Activities, Contact.

The exact visual design of the new pieces is to be drawn from Mobbin references and matched to the existing park-page style. The new pieces are the jump bar, video cards, contact rows, hours and the outline. The owner sees the result in the browser before merge.

## Uneven data: every section must look fine empty

Coverage varies a lot between parks (measured on 12 parks, 2026-12-13). When a section has nothing, it is left out, together with its jump-bar link.

- Weather: present in all 12 sampled parks.
- Contacts and addresses: present in all 12.
- Captions: present in all 12.
- Videos: present in 11 of 12. American Samoa has none.
- Passes: present in only 4 of 12.
- Hours exceptions: present in only 2 of 12.

Failure handling:
- The existing rule stays: without the NPS key, or if `/parks` fails, the page shows the "Live park info is unavailable" note.
- The videos call fails independently of `/parks`, the same way alerts already do. If it fails, the Videos section is simply absent; no error is shown.
- The outline is static, so it is always there. If a park's boundary couldn't be built, the header looks exactly as it does today.

## Data and requests

- `/parks`: no new request. The page reads more fields from the response it already fetches. Extend `NpsParkDetails` and `mapPark`, and clean text as today.
- `multimedia/videos?parkCode=…&limit=…`: one new request per park page, cached like details (24 hours). Keep only videos with an MP4 version whose URL is on www.nps.gov, and prefer the 720p one.
- Boundaries: build-time only, through a script, for example `npm run boundaries`. It needs the key locally. Its output is committed and must stay small; target a few KB per park after simplification.
- Every URL we render (video file, splash image, NPS links) must pass the existing NPS-host checks (`isNpsUrl` / `isNpsLink`).

## Non-goals

- Topics, webcams and audio. The owner dropped them: webcams rarely have images, and those they have are fixed thumbnails, not live frames.
- Rendering NPS galleries.
- Showing park outlines on the home map. The map never zooms in far enough.
- Personal data on the park page, such as visit dates or user photos. That belongs to a later collection or share feature.
- Tabs.

## Anti-goals

- A section that renders empty, or as a broken box, for small parks.
- Autoplaying or preloading video, which would cost data on phones.
- Any NPS call from the browser, or any use of the key outside server code.
- Breaking the map, collection or milestones when there is no key.

## Approaches considered

- **A. One long page, enticing content first.** Everything is visible, but it gets long on phones.
- **B. Tabs (Overview | Plan your visit | Videos), like komoot and Expedia.** Short, but it hides the enticing content behind clicks, and small parks get near-empty tabs.
- **C. A, plus a sticky jump bar.** Chosen by the owner. Nothing is hidden, it is easy to get around on phones, and empty sections simply drop their link.

## Settled after the builder check (my calls, from the data)

- **Where the jump bar lives.** It is part of the live sections, the first thing `ParkLiveSections` renders, so it knows exactly which sections exist. While they load, the existing skeleton shows and there is no bar. With no key, or when `/parks` fails, there is no bar either: the unavailable note is the only section.
- **"More" links.** Both point to `https://www.nps.gov/{code}/learn/photosmultimedia/index.htm`. That URL returned 200 for every park checked, while the `videos.htm` pattern returned 404 or 500 for some. Under About the link reads "More photos and videos on NPS ↗". The Videos section reuses the same link.
- **Video captions.** `captionFiles[]` gives `text/vtt` files on www.nps.gov. Add a `<track>` for English captions when the URL passes the NPS host check. Otherwise play without captions.
- **Hours exceptions.** List the exceptions whose `endDate` is today or later, measured at render time; the 24-hour cache is acceptable. Show at most 3, each with:
  - its name;
  - its date range;
  - "Closed" when every day is closed, otherwise the same compact hours summary used for standard hours.
- **Outline shapes.** Render every polygon of a park, islands included, as one silhouette, scaled to fit together. If a park's boundary can't be fetched or built, the script logs it and skips that park, without failing. That park's header looks as it does today.
- **Tests.** e2e runs without the NPS key (`NPS_API_KEY: ""` in `playwright.config.ts`), so it covers the no-key page: no jump bar, the unavailable note, and the static outline still shown. Everything that depends on data is covered by unit tests with fixtures: new fields, hours logic, the jump bar showing only links for sections that exist, and empty videos. No NPS mocking server.

## Left to the builder

- Exact simplification tolerance and output format for the outlines, within the size target.
- How many videos the request fetches before filtering. At least enough that 4 usable ones usually remain.
- Jump-bar active-section detection, for example IntersectionObserver, and the scroll offset under the sticky bar.
- Test approach. It follows the project's rules: test-first, a fixture-based NPS client test for each new field, and an e2e check that the jump bar links only to sections that exist.

## Addendum (owner, 2026-12-13): collapsed alerts and a photo viewer

- **Alerts collapse.** The heading reads "Current alerts (N)".
  - Each alert is a one-line row: icon, title and chevron.
  - Closure and danger alerts come first and keep their amber tint.
  - All rows start collapsed. Each opens on its own to show the description and "More info ↗".
  - Built on the project's Base UI accordion, so keyboard and screen readers work.
  - Mobbin: Square rules list, Savee FAQ.
- **Photo viewer.** Clicking a photo opens a dark full-screen viewer.
  - It shows the large image, a "2 / 12" counter, Close, ‹ › buttons, arrow-key and Esc support, and the caption and credit below the image.
  - The page still shows 3 photos, but the viewer browses every park image NPS returns that passes `isNpsUrl`. No extra request is made.
  - Mobbin: Airbnb and KAYAK photo viewers.
- **Smoother outlines (owner, 2026-12-13).** The blocky edges are real: many park boundaries follow the square-mile survey grid.
  - At build time, smooth each simplified ring with 2 passes of Chaikin corner-cutting. That's the middle row of the comparison the owner saw.
  - The overall shape is kept. Corners round off by about a quarter of an edge, and tiny specks may shrink.
  - No runtime cost; no new dependency.
