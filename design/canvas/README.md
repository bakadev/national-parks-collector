# Approved mockups (design canvas sources)

These files are the **approved visual design**. They were built in a private Claude design canvas, and the owner can share that canvas with your account if you want to click through the live boards. Everything needed to build is here in the repo.

**How to read them.** Each `*.dc.html` file is one board: plain HTML with **inline styles**, so it doubles as a precise spec for layout, spacing, sizes, colors and copy. Treat it as a reference, not code to copy. Build the real app with shadcn/ui and Tailwind per the plan. The files use a small templating layer:

- `{{name}}` is a value computed in the `<script type="text/x-dc">` class at the bottom of the file (`renderVals()`).
- `<sc-for list="{{items}}" as="p">…</sc-for>` repeats markup for each item.
- `<sc-if value="{{cond}}">…</sc-if>` renders conditionally.
- `onClick="{{handler}}"` binds to a function from `renderVals()`.

They won't render in a plain browser (the runtime lives in the canvas), so read them as source. Image paths have been rewritten to point at the real files in `design/`.

| File | Board | Use it for |
|---|---|---|
| `Main.dc.html` | **Art kit** | Patch frame (shield polygons, border, name band), milestone badge crop + ring + number chip, logo, header and texture |
| `Home.dc.html` | **Home — map (desktop)** | Hero over `home-header`, the two stats, progress bar, next-milestone card, search, legend, map + texture, park card popover, recently-collected strip |
| `Collection.dc.html` | **Collection (desktop)** | Milestone grid with rings, milestone detail dialog, Group by / Show controls, region sections with "x of y", patch grid + Collect buttons, the collect → celebration flow, and the full region list for all 63 parks |
| `Park.dc.html` | **Park page (desktop)** | Header card, alerts styling, About + NPS photo slots, sidebar (hours, fee, activities), the "live info unavailable" note (`apiAvailable` prop) |
| `Celebrate.dc.html` | **Collect celebration** | Dialog layout, confetti placement, step 1 (patch) → step 2 (milestone), step dots |
| `MobileHome.dc.html` | **Phone — map + park sheet** | 390px layout, two stat tiles, search, map, bottom-sheet park card, bottom tab bar |
| `MobileCollection.dc.html` | **Phone — collection + milestone sheet** | Horizontal milestone row with rings, Group by segmented control, region grid (3 columns), milestone bottom sheet with "Still to go" |
| `MobilePark.dc.html` | **Phone — park page** | Centered patch header, 3-stat row, sticky Collect bar above the tab bar |
| `ArtTest.dc.html` | Generated art test | History: the two image models compared. The owner chose **Nano Banana Pro** (top row) |
| `canvas.json` | Board index | Board sizes and titles |

**Known mockup shortcuts. Don't copy these:**

- The map in the mockups is `design/map-mockup.svg`: a hand-drawn outline with approximate pins. The real map comes from `us-atlas` data (plan Task 7). The mockup doesn't draw state borders, so the "state complete" fill appears only in the legend.
- Patch thumbnails in some boards use `design/patches/*.svg` (hand-drawn, **superseded**). The real patches are the generated images, framed by the app (see `Main.dc.html`).
- The NPS alert text, fee placeholder and "NPS photo" boxes are samples. Real content comes from the NPS API.
- Counts like "14 / 63" and "4 / 32" are demo data.
- The **"Backup" button** in the desktop header and the phone "More" menu was **dropped** after these mockups were made. The "More" menu holds only the light/dark appearance setting.
