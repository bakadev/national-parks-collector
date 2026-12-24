# Wishlist ("Want to go"): design

Status: **approved by the owner, 2026-12-24.** Nothing is built yet. Plan: `../plans/2026-12-24-wishlist.md`. Background: `wishlist-scoping.md`; where the two differ, this one is right.

## Goal

Let a signed-in person mark parks they want to visit, and see them on the map as a third state. Guests can see that the feature exists, and are asked to sign up when they try it.

**Not in this version:** ordering, a cap, notes or dates, sharing the list, a map filter, or any effect on milestones, stats and celebrations.

## What the owner decided

- An open, unranked list labelled "Want to go", with the label easy to change.
- Map dots: collected is orange inside and out, want to go is an orange border with a white middle, not yet is unchanged.
- Private: never on `/c/{code}` or `/share`.
- A section on the home page.
- Signed-in only, with the button and section as a sign-up teaser for guests.

## Rules

- A park is never both collected and on the list. Collecting it takes it off. Un-collecting does not put it back.
- The button is hidden on collected parks and on shared (view-only) pages.
- The list shows newest first.

## What people see

### The map

| State | Border | Middle |
|---|---|---|
| Collected | `--sunset` | `--sunset` |
| Want to go | `--sunset`, `max(1.5px, 21.5% of the dot)` | `--map-pin` |
| Not yet (unchanged) | `--map-pin-stroke`, 1.5px | `--map-pin` |

- That border is 1.5px on a phone and about 3px on desktop. The dot's size doesn't change, so badge positions and `gen:map` are untouched.
- Collected dots lose their white border everywhere the map appears, including shared pages.
- The legend gains "Want to go" between Collected and Not yet. Shared pages leave it out.
- The pin's spoken label becomes "Zion National Park, want to go", so the state never depends on colour alone.

### The button

A bookmark icon, outlined when off and filled when on, with `aria-pressed`. Its text is "Want to go" in both states.

- **Park page, desktop:** an outlined pill beside Collect.
- **Park page, phone:** a 48px round icon button in the sticky bar, between Collect and nps.gov.
- **Map card and phone sheet:** an icon button at the top right, level with the park name.
- **Collection grid:** no button.

### Home page

A "Want to go" section directly below "Recently collected", using the same sideways strip.

- **Signed in, with parks:** patches in their uncollected look, linking to each park. It shows the newest 8, with "See all →" going to the filtered collection.
- **Signed in, empty:** "Tap the bookmark on any park to save it here." in the same dashed box "Recently collected" uses.
- **Guest:** the dashed box with "Keep a list of the parks you want to visit next." and a "Sign up free" button.
- **Session still loading:** the box at its full height with no text, so nothing jumps or flashes the wrong message.

### Collection page

Show gains a fourth choice, "Want to go" (`?show=wishlist`), for signed-in people only. For a guest that address falls back to All. The four chips must fit at 390px, wrapping if needed.

### When a guest taps the button

A dialog on desktop, a bottom sheet on phones:

> **Save Zion for later**
> Sign up to keep a list of parks you want to visit. It's free, and the parks you've collected come with you.
> [ Continue with Google ]  Not now

- On the map, the park card closes first, so two sheets never stack.
- **The tapped park is saved once they're signed in**, so they don't have to find it again (see "Calls I made").
- Sign-in uses the existing Google flow and returns to the same page.
- While the session is loading, a tap does nothing visible until the answer is known, then acts on it.

The line about collected parks is true only for new accounts. Someone who signs in to an existing account sees the existing "parks picked while signed out weren't added" message.

### Privacy page

It lists what an account stores, so it must mention the list, that shared pages never show it, and the one tapped park a guest's browser remembers. (Found while planning.)

## How it's built

**Label.** `src/lib/wishlist.ts` exports `WISHLIST_LABEL = "Want to go"`, and all interface text is built from it. Code, the route, the query value and the table say `wishlist`, so a rename touches one line.

**Database.** Table `wishlisted_park (user_id, park_slug, added_at)`, shaped like `collected_park`: the same primary key, and it is deleted with the account. Migration `0003`.

**Server.**
- `getCollection` keeps returning collected parks only, so **shared pages cannot leak the list**. A new `getAccountCollection` adds the wishlist and is used only by the signed-in `/api/me` routes.
- `PUT` and `DELETE /api/me/wishlist/[slug]`, behind the same `requireUser` check. A `PUT` for a collected park changes nothing.
- Collecting removes the wishlist row in the same transaction, and so does the sign-up merge.
- Reads skip any wishlist row whose park is collected, which covers two devices saving at once.

**Browser.**
- `CollectionData` gains an optional `wishlist: Record<slug, { addedAt }>` and stays on `version: 1`, so a tab still running the old code keeps working.
- `AccountStore` gains `setWishlisted`. Wishlist and collect saves for one park share a queue, so they can't arrive out of order. A failed save rolls back only itself, so a failed collect puts the park back on the list.
- The guest store, `/share` and the guest merge payload don't change.
- The tapped park waits in `sessionStorage` for up to 30 minutes. It is saved after the sign-up merge finishes, skipped if that account has already collected it, then cleared. "Not now" clears it too.

## Approaches considered

- **Map dots:** five were mocked up at real size. The stitched ring was the clearest, but rings collide in Utah and the star badges would have to move. The owner chose the matching orange border.
- **Where the list lives:** a separate store would leave collection code alone, but "collecting takes it off the list" would then span two stores that can fail separately. Extending the account store keeps that rule in one place.
- **Guest teaser:** going straight to Google is one step shorter but gives no reason for leaving the page. A short dialog explains first.

## Calls I made (approved by the owner)

1. The home section goes **below** "Recently collected", because collecting is the point of the site.
2. A guest's tapped park is **saved after they sign up**. Until then it is remembered only in that browser tab.
3. The Collection page gets the "Want to go" filter, as proposed in the scoping doc.
4. Patches on the list look the same as any uncollected patch. The scoping doc's dashed patch outline is dropped, because the ring it echoed wasn't chosen.

## Known trade-offs

- On phones, want to go and not yet differ only in border colour, which is harder to see for some colour-blind people. The card and spoken labels carry the state in words.
- Two collected dots that touch can blur together at 1× on a phone. Zooming separates them.

## Testing

Test-first, with these cases pinned:

- Another person's `/c/{code}` response contains no wishlist.
- Collecting clears the entry; a failed collect restores it.
- An old-format cache still loads.
- An account's list survives a refresh, and doesn't show after sign-out on a shared device.
- The guest's tapped park is saved once after sign-up, and skipped when already collected.
- End to end in all three Playwright projects: add a park, see it on the map and home page, collect it, and see it leave the list.
- By eye at 390px, 768px and 1440px, light and dark.
