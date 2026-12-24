# Share page, visits and notes: design

Status: **draft for the owner's approval.** Nothing is built yet.
Mockup (approved 2026-12-24): private artifact "Share page and visits mockup"; its source is local-only in `design/generated/share-mockup/`. Where this document and the mockup differ, this document is right.

## Goal

Sharing should feel like showing off something you're proud of, and nobody should send something they haven't seen. Visits turn a checklist into a personal record. People choose exactly what others see, and nothing personal becomes public by accident.

**It works if:** someone can share in a few seconds knowing what the other person will see, the card makes a friend want to tap, and people can keep honest private notes without worrying they'll leak.

## Three releases

Each is built, reviewed and released on its own, with its own plan.

1. **Share page:** setup page, pictures, new link rules.
2. **Visits:** private visits and notes in the collection.
3. **Visits on the shared page:** the visits switch and public notes.

A release shows no control for a later one. So Phase 1 has no visits row on the share page, and Phase 2 has no "Show on my shared page" switch.

**Not included:** photos, sharing the wishlist, custom colours or text on pictures, several links per person, link analytics, separate pages per park visit, visits for guests.

## What the owner decided

- **One link per person.** It always opens the whole live collection. Picking a park, badge or state changes only the picture and words that go out with that share.
- Three ready-made picture styles, not a free-form editor.
- Show and hide choices apply to the page wherever its link was sent.
- Guests can share only the whole collection. Everything else is a sign-up tease.
- Share becomes a third phone tab and a header link.
- All three phases were mocked up together, and are built one at a time.
- Patches must never look stretched. The mockup's visit cards did this; it was a mockup layout bug.

## Rules that always hold

- The wishlist is never shared.
- Links already sent keep working: `/c/{code}` and `/share?c=…&n=…`.
- Shared pages and pictures stay out of search engines.
- Private notes and exact visit dates never reach a recipient: not in the page, its data, the picture, the link or the words.
- Nor does the time a park was marked collected. **Today's live page breaks this:** it sends every `collectedAt` to the browser. Phase 1 fixes it. The order parks were collected in may still be used, because the map's state art depends on it.
- Everything works on phone and desktop, light and dark, by keyboard and by screen reader.
- A patch keeps its 100:120 shape in every layout. Containers never stretch it.

---

# Phase 1: the share page

## Addresses

| Address | What it is |
|---|---|
| `/share` | The setup page |
| `/share?c=…&n=…` | A guest's shared page, as today. A `c` that can't be read shows "This link doesn't work" |
| `/c/{code}` | A signed-in person's shared page, as today |
| `/c/{code}?f=park-zion&s=map` | The same page, with a chosen feature and style for the card |

- `f` is `park-{slug}`, `badge-{milestone id}` or `state-{postal code}`, lowercase. The prefix matters: `ak` is both a milestone and a state. No `f` means the whole collection.
- `s` is `map` or `green`. No `s` means the first style.
- An unknown, unearned or no longer true `f`, or an unknown `s`, falls back to the whole-collection card or the first style. It is never an error and never says what is missing.
- `f` and `s` never change the page itself, only its title, description and picture.
- `/share?f=…` opens the setup page with that feature chosen. An invalid one opens on Everything.

## Ways in

The dialog goes away. The header's More menu item, the footer link and the collection page's Share button all open `/share`. The desktop header and phone tab bar gain **Share**, after Map and Collection. The More menu item is then a duplicate, so it is removed.

Each celebration step (park, badge, state) gains a quiet "Share" button under Continue or Done. It closes the celebration and opens `/share` with that thing chosen, for guests on Everything.

## The setup page

Desktop has controls on the left and the preview, link and buttons on the right, which stay in view while scrolling. On a phone the preview comes first, then the controls. Copy link and Share stay pinned above the tab bar.

**Preview**, three tabs:
- **In a message:** the picture with the title and description a message app shows.
- **Your page:** the real shared page, view-only, in a scrolling box.
- **Image:** Square or Tall, with Download.

**Show off:** Everything, Park, Badge, State. The last three show a strip of what this person has collected, earned or completed, newest first. A kind with nothing in it is disabled, with a short reason ("Finish a state to show it off"). Below it: "Changes the picture and words that go with your link. Friends always open your whole collection, and cards you've already sent keep their picture."

**Picture style:** three small live pictures to pick from.

**On your page:** switches for Your name, Map and Milestones, all on by default. They save at once. If saving fails, the switch goes back and says so.

**Your link:** the sharing switch and Reset.

Choices of feature and style are not saved; each visit starts on Everything unless the address says otherwise.

### Hiding things

- **Name off:** the title becomes "A national parks collection" on the page, the card, the words and new pictures. The name isn't sent to the recipient at all.
- **Map or Milestones off:** that section is left out of the page. Someone could still work these out from the patches, which are always shown.
- These two switches arrange the page; they are not privacy controls. The Map style and badges can still be chosen for a picture, and someone who edits the link's ending can get a picture of any earned thing. Only the name switch (and, later, the visits switch) truly withholds something.

### Words

| Feature | Card title | Under it |
|---|---|---|
| Everything | Sam's collection | 23 of 63 national parks |
| Park | Zion, collected by Sam | 23 of 63 national parks |
| Badge | Mighty 5, earned by Sam | 23 of 63 national parks |
| State | Utah complete, by Sam | 23 of 63 national parks |

Without a name, the "by Sam" part goes. The device share menu gets the title and the link.

## Turning sharing on and off

| State | Meaning | Copy and Share |
|---|---|---|
| Never used | No link has been given out | Work, and turn sharing on. The page says so beside the buttons |
| On | The link works | Work |
| Off | The owner turned it off | Replaced by "Turn on sharing" |

- Opening the page, choosing and previewing never turn sharing on. **This changes today's behaviour**, where opening the dialog creates a working link.
- Everyone who already has a link keeps its current state. Existing on links stay on.
- Copy happens at once, inside the click, because browsers block a delayed copy or share. So the code must already be known: the server may create it in the "never used" state when the page loads. Such a link shows "This collection isn't shared".
- Pressing Share turns sharing on before the device's menu opens, because the app may fetch the card straight away. Cancelling that menu leaves sharing on, and the page shows that it's on.
- Downloading an image doesn't turn sharing on, and works in every state.
- If the copy worked but turning on failed, say "Link copied, but sharing didn't turn on" with a retry.
- **Turning off** asks first: "Every link you've sent stops working. Turn sharing back on and the same links work again."
- **Reset** asks first: "Every link you've sent stops working for good. You'll get a new one to share." It keeps the current on or off state and the show and hide choices.
- `/account` keeps its Sharing card, with the same switch, wording and confirmations, plus a link to `/share`. Both read the same record.

## Guests

- Their name (optional, as today), the whole collection, the first style, both previews, Copy and Share.
- "A snapshot of today. Parks you add later need a new link."
- **Their preview needs our server.** Opening `/share` with parks collected sends the parks, and the name once typing pauses, to draw the picture. It is sent in the request body, never in an address, and is neither stored nor logged. The privacy page says so. *(Owner to confirm: today's page promises that nothing about a guest's collection is sent to us.)*
- Park, Badge, State and Image show a lock and lead to the existing sign-up prompt. A short card says what an account adds.
- **Nothing collected** (guest or signed in): "Nothing to share yet", with a button to the map. If a signed-in person with nothing collected already has sharing on, the page also shows the sharing switch, so they can turn it off.

## The pictures

| Style | Everything | Park, badge or state |
|---|---|---|
| First | "Patches": a wall of patches | "Close-up": the art, large, on cream |
| `map` | "Map": the map with collected dots | "Map": the same, with the art beside it |
| `green` | "Number": a huge count on forest green | "Forest": the art on forest green |

- **Sizes:** 1200×630 for link cards, 1080×1080 and 1080×1920 for downloads. All are JPEG, always in the light palette, and carry the site's logo and address.
- **The wall** shows newest first (A–Z for guests, whose links carry no order) and must look deliberate at 1, 2, 5, 12, 20 and 63 patches: bigger patches when there are few, cut off at the edges when there are many.
- **The map** includes Alaska, Hawaii and the island parks, so every collected park has a dot.
- **State art** uses the same choice of park as the site's map. States with no art there use the map's green.
- Text always fits: a 40-character name, "Black Canyon of the Gunnison", "Beyond the Lower 48".
- A name with characters our fonts can't draw is left off the picture only. The picture maker never fetches fonts or emoji from another service.
- A picture that can't be made falls back to today's site card. It never breaks the page.
- **The preview is the real picture** from the same code that makes the sent one, so they always match.

## What message apps and search engines may read

- `robots.txt` keeps blocking everything for everyone, except that named link-preview fetchers may read `/c/`, `/share` and the picture addresses. Likely names: `facebookexternalhit`, `Twitterbot`, `Slackbot-LinkExpanding`, `Discordbot`, `WhatsApp`, `LinkedInBot`, `TelegramBot`. Check each against its owner's documentation when building.
- Shared pages keep `noindex`; pictures send `X-Robots-Tag: noindex`.
- `/c/{code}` pages and pictures aren't stored by shared caches, so turning sharing off takes effect on the next request.
- We can't control what an app has already saved. The same feature sent again may show the app's older picture; the picture's address changes when its content does, which helps.

---

# Phase 2: visits

A collected park can have any number of visits, including none.

- **A visit** has a date and an optional note of up to 500 characters, plain text with line breaks. The date is a full date, a month and year, or a year.
- Not in the future, and not before 1900. "Today" is the person's own; the server allows for the time zone furthest ahead.
- At most 200 visits per park. The count always comes from the visits.
- Visits sort newest first. Within the same year, one with only a year comes after those with a month; likewise a month without a day.
- The day a park was marked collected is never shown as a visit or turned into one.
- Visits never affect collected status, progress, milestones or celebrations. Collecting stays one tap.

**Where:** on `/collection`, choosing a collected patch opens that park's dialog, at `/collection?park=zion` so Back closes it. **This changes today's behaviour**, where a patch goes to the park page; the dialog has a "Park page" link, and uncollected patches still go straight there. The address opens nothing if the park isn't collected. Shared pages are unchanged. A patch with visits shows "3 visits" under its name.

**The dialog** shows the patch, "3 visits, first in 2014", Add a visit, and the list with Edit and Delete. At the bottom: Share this park, Park page, Remove from collection. Deleting a visit asks first when it has a note. A failed save keeps what was typed.

**Guests** see the same dialog with an invitation instead of the list: "Remember every trip". Park page and Remove still work.

**Removing a park with visits**, from anywhere it can be un-collected, asks first: "Your 3 visits and their notes will be deleted too. This can't be undone." The server refuses to remove a park with visits unless the request says the visits may go, so an out-of-date tab or second device can't delete them silently. Collecting the park again starts with no visits.

Everything in this phase is private.

---

# Phase 3: visits on the shared page

- **Visit counts and dates:** one switch under On your page, off by default. Shared dates show month and year at most.
- **Notes:** each has its own "Show on my shared page" switch, off by default, in the park's dialog. There is no "share all notes". A public note is marked with an eye and "On my shared page"; a private one with a lock and "Only you can see this".
- Emptying a note makes it private again. Editing a public note keeps it public, with the switch in view.
- A new visit or note is never public because a link happens to be on. The visits switch is what makes counts and dates public: while it's on, new visits count on the shared page too, and the Add a visit form says so.
- The share page says how many notes are public, and lists them, each linking to its park.

**On the shared page,** a Visits section sits between Milestones and Patches, with one card per park:

| Visit switch | Card shows |
|---|---|
| On | "Zion: 3 visits, first in 2014" or "Acadia: 1 visit, in 2021", then public notes with month and year |
| Off | Public notes only, without dates. Parks with no public note have no card |

- Notes are shown as plain text, never as links or formatting.
- With the switch on, a park with visits but no public notes still gets a card.
- With the switch off, neither counts nor dates are sent.
- Pictures and words never include visits or notes.
- The server builds what a recipient gets as its own small type, naming only the allowed fields. It never sends a private record and hides parts of it.

---

# How it's built

## Approaches considered

1. **Draw pictures on the server with Next's own `next/og` (chosen).** One maker for card, download and preview, so they can't differ. Works for message apps, which don't run page code.
2. **Draw them in the browser.** Fine for downloads, but message apps would still need a server version, so there would be two to keep matching.
3. **Make every picture ahead of time.** Impossible for whole collections, which are all different.

A trial on 2026-12-24 with the real art (a laptop, not the server) found:

| Picture | Time | PNG | JPEG |
|---|---|---|---|
| Wall, 1200×630 | about 0.3 s | 795 KB | 133 KB |
| Map, 1200×630 | about 0.03 s, plus 0.03 s for the map | 232 KB | 39 KB |
| Wall, 1080×1920 | about 0.7 s | 2.6 MB | 328 KB |

It also found that WebP art comes out blank, and the patch's name band escapes its shape. So:

- A build step makes finished patches (shape, art, name), badges and state art as transparent PNGs. The picture maker only places them.
- The map is one SVG turned into an image by `sharp`, which also makes the final JPEG. `sharp` moves from a development to a runtime dependency.
- Oswald and Inter are kept in the repo as files the maker can read (not WOFF2). Both are under the SIL Open Font License; include it.
- The app container has 512 MB. Make at most two pictures at once, keep a small bounded cache keyed by everything that affects the picture, and measure on the Alpine image before release.

## Data

- `share_link` gains show name, show map and show milestones (default true), and a way to tell "never used" from "turned off". `enabled` now defaults to false. Existing rows count as used and keep their state. Phase 3 adds show visits (default false).
- Phase 2 adds `visit`: id, user, park, year, month and day (both optional; no day without a month), note, created and updated times. It belongs to the collected park, so removing the park or the account removes its visits. Phase 3 adds whether the note is public (default false).
- The picture for a link is served under `/c/{code}/`, and only while sharing is on. The owner's preview uses a signed-in address that works in every state. A guest's sent card is made from `c` and `n`; their preview is made the same way from the request body. A park just collected must finish saving before its preview is drawn.

## Privacy page

Updated in the same release as each feature:
1. What the page, card and pictures show, that preview services fetch them, and that opening Share as a guest sends the parks and name to draw the preview, without storing them.
2. That visits and notes are stored, are private, and are deleted with the park or account.
3. What the visits switch and public notes reveal.

The Account page's delete wording gains visits in Phase 2.

## Tests that matter most

- A recipient's page source contains no collected time, hidden name, private note, exact visit date or wishlist park (each planted with a recognisable value).
- Opening, choosing and previewing leave sharing off; Copy and Share turn it on; a turned-off link stays off until switched on.
- Old `/c/` and `/share?c=` links open as before.
- Turning off stops the page and its pictures; reset stops the old code.
- An unearned feature falls back without revealing anything.
- A patch measures 100:120 everywhere it is drawn, including visit cards and the dialog.
- Pictures at each wall size, with the longest name and park, checked by eye before release.
- Removing a park with visits is refused by the server without permission.
- A real link pasted into iMessage and one other app after release, by the owner.

## Left to the builder

Component and file names, exact spacing within the mockup, how the picture cache is stored, and how the picture maker is split up.
