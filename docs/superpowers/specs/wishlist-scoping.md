# Scoping: "Next up" (a wishlist as a third map state)

Status: **scoping, decided.** The design is `2026-12-24-wishlist-design.md`; where they differ, the design is right. Nothing is built. 2026-12-13, updated 2026-12-24.

> This reopens a settled decision. `docs/HANDOFF.md` → "Decisions already made" says: "8 milestones … **No 'want to go' list.**" If the owner goes ahead, log the reversal in the Deviations log.

## Owner's decisions (2026-12-24)

These override anything below that disagrees.

1. **Build it.** The "No want-to-go list" decision is reversed.
2. **An open list called "Want to go"**, with no cap or order. The label lives in **one constant** so it can be renamed later; code, routes and tables use the neutral word `wishlist`.
3. **Map treatment: matching orange border** (the owner's own option, chosen from five mocked up at real size). Collected = orange border and orange inside, want to go = orange border and white inside, not yet = unchanged.
4. **Private only.** Never on `/c/{code}` or `/share`.
5. **Home page:** add a "Want to go" section. See the design for where it sits.
6. **Signed-in only.** Guests see the button and the section as a teaser that prompts them to sign up; nothing is stored for them.

What decision 6 removes from the scope: the wishlist in guest localStorage and in the guest-to-account merge (task 4 and the "Guest → account merge" row in §1). It adds the signed-out teaser.

## 1. What exists today, and what a third state touches

**How parks are drawn now.** The map has **no patches**. Each park is a **pin dot** (`map-pin.tsx`) in a 44px hit area. On desktop the dot is 14px; on a 390px phone it is 7px (`--pin-dot: clamp(7px, 1.15cqw, 14px)`). Pins keep that size when the phone map zooms.
- *Not yet:* a white dot (`--map-pin`, cream in dark mode) with a 1.5px grey-brown rim (`--map-pin-stroke`).
- *Collected:* a solid `--sunset` (#e0782f) dot with a white or cream rim.
- *State complete:* the state takes its featured park's art (`state-fills.ts`, `state-fill.tsx`). Insets and small states also get a star badge, and the badge positions are computed against `PIN_DOT_R` (`map-badge.ts`).
- *The legend* (`map-legend.tsx`) shows Collected, Not yet, State complete and "with park art".

**Patches** appear in the park card, the park header, the collection grid and the share pages. An uncollected patch is drawn `grayscale(1)` at 42% opacity (`patch.tsx`).

**Places a third state touches:**

| Area | Today | What changes |
|---|---|---|
| Client model | `CollectionData { version: 1, parks }`, stored under `parks-collector:v1`; `sanitizeCollection` rejects anything that isn't `version: 1` | Add an optional `wishlist: Record<slug, { addedAt }>` and **stay on `version: 1`**. A v2 blob would read as empty in a tab still running the old code, and that tab's next toggle would write back a single park, wiping the collection. Worst case with the optional field: an old tab drops the wishlist, never the parks. |
| Stores | `CollectionStore.setCollected`; `AccountStore` queues ops per park and rolls back a failed save | Add `setWishlisted(slug, on)`. Ops gain a kind. Collecting a park also clears it from the wishlist. |
| Guest → account merge | `syncAccount` returns early when the guest has **no parks**, and `merge` posts `{ parks }` only. The pending-merge key holds `{ version: 1, parks }`. | Merge when there are parks **or** wishlist entries. Post `{ parks, wishlist }` and drop wishlist entries for parks that are collected. Read old pending keys that hold only parks. If this isn't fixed, the merge deletes `parks-collector:v1` and the guest's wishlist is lost silently. |
| Server | `collected_park (user_id, park_slug, collected_at)`; migrations 0000–0002 | New table `wishlisted_park (user_id, park_slug, added_at)` with the same PK and cascade, and migration `0003` (`npm run db:generate`). Add `PUT/DELETE /api/me/wishlist/[slug]` behind the same `requireUser` cross-site check. `GET /api/me/collection` returns `wishlist`. `PUT …/collection/[slug]` deletes the wishlist row **in the same transaction**. |
| Share pages | `/share?c=` is a frozen bit field of collected parks only. `/c/[code]` calls `findShared` → `getCollection` | **Privacy trap:** once `getCollection` returns the wishlist, `/c/{code}` would publish it. `findShared` must strip it, and a test should pin that. `/share` links need no change unless the wishlist is shared (that would need a v2 code). |
| Milestones / stats | Count `data.parks` only (`milestones.ts`, home stats, nudges, celebrations) | No change if the wishlist doesn't count, which is the recommendation. |
| Collection page | Show: All 63 / Collected / Not yet (`group-parks.ts`) | Add a **Next up** filter and a ghosted-patch treatment (§2). |
| View-only | `ViewOnlyProvider` hides Collect on shared pages | Hide the new toggle the same way. |

## 2. Drawing the third state on the map

The numbers that decide this: the closest pins are 16 SVG units apart (Badlands and Wind Cave; Bryce and Zion). That is **~19px on desktop and ~6px on a phone at 1×**, so phone dots already touch. Contrast against the land: sunset is 2.5:1 on light land and 4.0:1 on dark; the grey rim is 3.7:1.

```
            Not yet        Next up                  Collected
A ring      (○)            ( ○ ) dashed sunset ring  (●)
B pip       (○)            (○)▸ small bookmark        (●)
C core      (○)            (◉) sunset centre          (●)      ← recommended
```

**A. Stitched ring.** Keep the white dot and add a dashed sunset ring 2–3px outside it. This is the "dashed ring" idea, and it echoes the patch embroidery.
- *At real size:* the footprint grows from 14px to about 22px on desktop, wider than the 19px gap, so rings overlap in Utah and South Dakota. On a phone the 7px dot becomes 13px, and dashes on a circle that small show only 3–4 dashes and look like a blur.
- *Colour-blind safety and contrast:* shape-coded, so safe. Light mode is weak: a thin 1.5px sunset stroke at 2.5:1 against the land.
- *Style fit:* the best of the three ("not sewn on yet").
- *Build cost:* medium. A larger footprint means raising `PIN_DOT_R` and rerunning `gen:map` for the badge clearances, then re-checking the inset-overlap tests.

**B. Bookmark pip.** Keep the white dot and add a 5–6px bookmark glyph at the upper right. This is how [Airbnb](https://mobbin.com/screens/f8b6ffdb-fec3-43a1-8cf9-65df1d0105a0?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) marks a saved place (a heart pip on the marker), and [corner](https://mobbin.com/screens/74cc935e-2d23-4f24-921b-1377b9508eb5?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) uses a bookmark flag plus a "saved" label.
- *At real size:* clear on desktop. On a phone at 1× the pip lands on the neighbouring dot.
- *Colour-blind safety and contrast:* shape-coded, so safe. Forest on light land is 7.9:1, but on dark land it is 1.3:1, so it needs its own dark-mode token.
- *Style fit:* the glyph reads as app chrome rather than patch art. It is still the best-understood sign of "saved".
- *Build cost:* medium–high. It needs an extra element with z-order rules inside the pin, badge clearance, and per-mode tokens.

**C. Sunset core ("half-stitched").** Keep the white or cream dot with its grey rim and fill the centre ~50% with sunset. The three states then read **empty → started → full**, which is the collecting metaphor.
- *At real size:* no change to the footprint, so clusters, the zoom pane and badge clearance are unaffected. Desktop shows a 6–7px core, which is clear. On a phone the core is ~3px: subtle at 1× but visible, and any zoom helps because the dots spread apart.
- *Colour-blind safety and contrast:* it reads by fill pattern, not hue. Inside the dot the core contrasts 3.0:1 with white (light mode) and 2.6:1 with cream (dark), and it works the same in both modes with existing tokens.
- *Style fit:* good, like a knot stitched in the patch thread colour. The legend icon is trivial.
- *Build cost:* **low.** A `variant` prop instead of `collected`, one `::after`, an aria-label ("…, on your Next up list"), and one legend item.

*Rejected: a distinct tint* (e.g. a forest-green dot). In dark mode `--primary` #4f9a77 against sunset is 1.1:1 in luminance, which makes them indistinguishable for most colour-blind users and close even for others. Hue-only legends like [Scoot](https://mobbin.com/screens/1373e021-7f37-40ea-8520-05db63d21ed2?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) and [Maxima Therapy](https://mobbin.com/sites/sections/fd7064d7-a026-4e29-9789-1b3c6f124d85?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) show the problem.

**Recommendation: C on the map, and A's dashed "stitch" on patches,** where there is room for it. A Next-up patch in the collection grid and the park card stays grayscale but at ~70% opacity (not 42%), with a dashed sunset shield outline (an SVG polygon on the `OUTER` points, `stroke-dasharray`). That links both treatments to "not stitched on yet". [AllTrails' bucket list](https://mobbin.com/screens/2cfd2bb3-64bb-45b3-8522-f92d85e83af2?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) uses the same idea: a dashed check ring for not-done items, with a "1/5 completed" bar. In the DOM, draw Next-up pins after the other pins in their cluster so their cores aren't covered. Wishlisted parks never affect state fills.

## 3. Rules (recommended defaults)

- **Collected and wishlisted at once?** No. Collecting clears the park from the list, on the server in the same transaction. Un-collecting does not put it back. The toggle is hidden on collected parks.
- **Cap or order?** No order in v1: list by date added, newest first. No hard cap, because a cap needs a "list full" state. If the owner wants "Next up" to mean a short ranked list, the alternative is a cap of 5 with drag order (+1 task, plus a `position` column). The name follows from this choice (see Q2).
- **On public share pages?** No. It is a private plan. `findShared` strips it and the legacy `/share` code is unchanged.
- **Counts toward milestones?** No. Milestones, stats, nudges and celebrations count collected parks only. Optional: when a listed park is collected, the celebration says "Crossed off your Next up list".
- **Legend or filter?** Add a third legend item ("Next up", drawn like the pin), as in [Shell's legend](https://mobbin.com/screens/fed23c41-7b71-4161-8167-ac0f96257a7f?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp). No map filter in v1; the Collection page's Show control gets "Next up".

## 4. The toggle: where and what it says

- **Park page.** On desktop, a secondary outlined pill beside Collect in the header: "Add to Next up" (bookmark icon), which becomes "On Next up" (filled bookmark) and is `aria-pressed`. On phones, a 48px round icon button in the sticky bar between Collect and the nps.gov icon. Collect keeps `flex-1` and still gets ~240px at 390px. Precedent: [ASOS](https://mobbin.com/screens/f45f3a2a-a4f8-4200-a737-a72100b73faa?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) puts a square save button beside "Add to bag", and [SSENSE](https://mobbin.com/screens/5127fc1a-6683-48ae-b4f0-2e6046b95cc8?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) uses a text "Add to wishlist" next to the primary action.
- **Map card (popover and sheet).** An icon-only bookmark at the card's top right, by the name, so the Collect / View park row stays as it is. This follows the [Airbnb map card](https://mobbin.com/screens/fbc85668-e52a-4391-8c70-f64b7161c5ad?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp), [Viator](https://mobbin.com/screens/42dd6965-7db3-4dfb-a66d-1c29699a95a4?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) and the [Airbnb wishlist](https://mobbin.com/screens/f9336244-41b4-46c3-80bc-a3749c31aa4f?utm_source=claude-code&utm_medium=ai-assistant&utm_source_platform=mcp) hearts.
- **Collection grid:** no toggle in v1. Cells already carry Collect and are tight. The filter and the dashed patch are enough.
- **Icon:** a bookmark, not a heart. A heart reads as "favourite", which suggests a park you have already loved.

## 5. Open questions for the owner (most important first)

1. **Reopen "No want-to-go list"?** It is a recorded decision, and HANDOFF also says not to add features outside the specs.
2. **"Next up" as a short ranked list, or an open wishlist?** This sets the name, a cap, ordering and one extra task. Other names: "Want to go", "Bucket list".
3. **Map treatment:** is C (sunset core) acceptable, given it is subtle on phones at 1×? Or is the stitched ring worth its cost?
4. **Private only?** Confirm it never appears on `/c/{code}` or `/share`.
5. **Home page:** add a "Next up" strip beside or instead of "Recently collected" when the list isn't empty? (Not scoped.)
6. **Guests:** should guests get it too (recommended: yes, the same as collecting)?

## 6. Rough tasks

1. **Decision log.** Record the reversal and the rules in HANDOFF, and update the "No want-to-go list" line.
2. **Model and stores (TDD).** Add the optional `wishlist` to `CollectionData` and `sanitize`, `setWishlisted` in the LocalStorage and Account stores, and make collecting clear the entry. Include an old-tab write-back test.
3. **Server.** `wishlisted_park` and migration `0003`, the repo, `PUT/DELETE /api/me/wishlist/[slug]`, the GET payload, collect-clears-wishlist in one transaction, and `findShared` stripping the wishlist. Add db tests.
4. **Merge.** Handle a wishlist-only guest, the `{ parks, wishlist }` payload, old pending keys, and drop entries for collected parks. The 409 path discards it like the parks.
5. **Toggle.** A `NextUpToggle` (bookmark, `aria-pressed`, hidden when collected or view-only) in the park header, the sticky bar and the park card.
6. **Map.** The pin variant (sunset core), the aria-label, the cluster draw order, and the legend item. Check at 1440 and 390px in light and dark.
7. **Collection page.** The "Next up" Show filter (`?show=next`) and the ghosted dashed-outline patch.
8. **e2e.** List a park, see it on the map, collect it (it leaves the list), sign up (it merges), and check it doesn't appear on `/c/{code}`. Cover all three Playwright projects.
