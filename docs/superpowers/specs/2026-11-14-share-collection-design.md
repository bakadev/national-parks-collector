# Share a collection: design

Approved by the owner on 2026-11-14.

## Why

The owner wants to show others what they have collected. There are no accounts or database, so the link itself has to carry the collection. If accounts arrive later, sharing can move to stored collections.

## Goals

- A page that shows only one collection's collected patches and earned milestones, plus the map, view-only.
- A Share button that produces the link to that page.
- An optional name, typed when sharing and carried in the link.

## Non-goals

- Live links. A link is a snapshot; parks collected later need a new link.
- Collected dates in the link.
- A generated preview image. Link previews are text only for now.
- Search indexing. The site stays noindex.
- A Share item in the phone tab bar (it holds destinations, not actions).

## Anti-goals

- The shared page must never read or change the visitor's own collection.
- No Collect buttons on the shared page.
- Old links must not break when parks are added.

## Approaches

1. **Bit field in the URL (picked).** About 12 characters for all 63 parks. Needs a frozen park order.
2. **Slug list in the URL.** Readable, but several hundred characters and awkward to paste.
3. **Stored collections with an id.** Needs a database and accounts; deferred with them.

## Design

- **Link:** `/share?c=<code>&n=<name>`. `c` is a version digit (`1`) then a base64url bit field, one bit per park in `SHARE_ORDER` (`src/lib/share.ts`). The order is frozen and pinned by a test; new parks are appended. `n` is trimmed, single-spaced, at most 40 characters.
- **Broken or empty link:** a "This link doesn't work" page with a link to the map.
- **Page, top to bottom:** "Shared collection" eyebrow, "{Name}'s collection" (or "A national parks collection"), "{n} of 63 parks · {s} of 32 states complete" with a progress bar; the map with collected pins and completed states (pin cards have no Collect button; phone zoom works); earned milestones only (hidden when none); collected patches grouped by region, each linking to its park page; a "Start your own collection" card.
- **State art:** with no dates, a complete state shows its first park A–Z.
- **Rendering:** server-rendered from the URL, so the page and its link preview need no browser storage.
- **Share button:** beside the Collection heading and in the More menu. A dialog with the optional name (remembered on the device), the link, Copy link, the system share sheet where available, and a preview link. With nothing collected it says to collect a park first.

## Owner's choices

Optional name; map included; parks only (no dates); text-only link preview.
