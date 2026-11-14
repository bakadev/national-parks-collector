# Art prompts (Higgsfield)

This file records how every image in `design/generated/` was made. All 63 park patches now exist (the last 60 were generated 2026-11-14). The originals are local-only in `design/generated/patches/`, and `npm run import:art` converts them to `public/patches/{slug}.webp`. To regenerate a patch, reuse its prompt below.

## Settings used

| Asset | Model | Aspect | Resolution | Cost each |
|---|---|---|---|---|
| Park patch art | `nano_banana_pro` | 4:5 | 1k | 2 credits |
| Milestone badge | `nano_banana_pro` | 1:1 | 1k | 2 credits |
| Home header | `nano_banana_pro` | 21:9 | 2k | 2 credits |
| Map texture | `nano_banana_pro` | 16:9 | 2k | 2 credits |
| Logo mark | `gpt_image_2_6`, `output_format: svg` | — | — | 0.25 credits |

The owner compared `gpt_image_2_6` (painterly) against `nano_banana_pro` (flat screen-print) and chose **Nano Banana Pro**. The comparison is in `design/generated/test-1/`.

## Park patch prompt = STYLE + SUBJECT + FRAMING

**STYLE** (identical for every patch):

> Vintage mid-century national park travel poster illustration, screen-print style with flat layered color shapes, subtle paper grain, bold simplified forms, warm golden-hour palette of teal, burnt orange, cream, deep forest green and dusky pink, stylized clouds.

**SUBJECT** (one per park, see the table): `Subject: {Park name} National Park, {State}: {subject line}.`

**FRAMING** (identical for every patch):

> Keep the main subject in the upper three quarters; the bottom quarter is calm simple foreground ({foreground}) with no important detail. Absolutely no text, letters, words, numbers, logos, signatures or borders. Full bleed, edge to edge.

The bottom quarter is covered by the app's name band, which is why it must stay calm. Reject any result that contains lettering. Save each original as `design/generated/patches/{slug}.png`, then convert with `npm run import:art` (extend the script's list) or `sharp` to `public/patches/{slug}.webp` at 720px tall, quality 80.

## Already generated

| Slug | File | Subject line used |
|---|---|---|
| zion | `test-1/nbp-zion.png` | the Virgin River winding through a narrow canyon between towering red and cream sandstone cliffs, cottonwood trees along the riverbank, a tall sandstone peak glowing in sunset light (foreground: river and ground) |
| glacier | `test-1/nbp-glacier.png` | a turquoise alpine lake below jagged snow-streaked peaks, dense evergreen forest along the shoreline, a white mountain goat standing on a rocky ledge in the middle distance (foreground: lake water and rocks) |
| everglades | `test-1/nbp-everglades.png` | vast sawgrass marsh and still water reflecting a low orange sun, a white great egret standing in the shallows, a distant hammock of cypress and palm trees on the horizon (foreground: sawgrass and water) |
| placeholder | `support-1/placeholder.png` | a generic American wilderness scene with no recognizable landmark: layered forested ridgelines receding into haze, one distant soft mountain, a calm lake in the middle distance, a low sun |

## The other 60 parks (generated 2026-11-14)

All generated with `nano_banana_pro` (4:5, 1k), with the three approved test patches (Zion, Glacier, Everglades) attached as `image_references`. Each prompt was STYLE + "Match the illustration style of the reference images (palette, flat layered shapes, grain) but compose a completely new scene; do not copy their subjects." + (from batch 2 on) "One continuous scene filling the whole frame: no inset panels, no margin, no frame." + SUBJECT + FRAMING. Some subject lines were sharpened a little from the table below, e.g. "a lone free-standing red sandstone arch". Hot Springs needed one retry; it now also says "The building facades are plain and blank: no signs, no nameplates, no lettering anywhere on the buildings." Use the same pattern if any patch is ever regenerated.

Subject lines:

| slug | State | Subject line | Foreground |
|---|---|---|---|
| acadia | Maine | a granite headland with a white lighthouse above crashing Atlantic surf, spruce trees and a sunrise over the ocean | rocks and surf |
| american-samoa | American Samoa | steep green volcanic ridges dropping into a turquoise lagoon with a coral reef, palms and a fruit bat silhouette | lagoon water |
| arches | Utah | a lone red sandstone arch on a slickrock bowl with the snowy La Sal mountains far behind | slickrock |
| badlands | South Dakota | banded pink and tan eroded spires and buttes, a bighorn sheep on a ridge, open prairie sky | grass and clay |
| big-bend | Texas | the Rio Grande cutting a deep canyon below desert mountains, ocotillo and agave in bloom | desert scrub |
| biscayne | Florida | a small coral-key lighthouse on clear turquoise water, mangroves and a pelican in flight | shallow water |
| black-canyon-of-the-gunnison | Colorado | a sheer dark-walled canyon with pink pegmatite streaks and a thin river far below | canyon rim rock |
| bryce-canyon | Utah | a vast amphitheater of orange hoodoo spires glowing at sunrise, ponderosa pines on the rim | rim trail |
| canyonlands | Utah | a stone arch framing a sunrise over layered red canyons and mesas | slickrock |
| capitol-reef | Utah | white-domed sandstone cliffs above a green orchard and a historic barn | orchard grass |
| carlsbad-caverns | New Mexico | a vast underground chamber of glowing stalactites and stalagmites, bats streaming out of a cave mouth at dusk | cave floor |
| channel-islands | California | a rugged island sea arch with a kayak and a small island fox on a cliff | ocean water |
| congaree | South Carolina | towering bald cypress trees with knees rising from dark floodplain water, dappled light | water and cypress knees |
| crater-lake | Oregon | a deep blue caldera lake with a small forested island cone, snow on the rim | rim snow and pines |
| cuyahoga-valley | Ohio | a tall waterfall over layered rock ledges in an autumn forest, a covered bridge | river stones |
| death-valley | California and Nevada | rippled golden sand dunes at sunset with salt flats and purple mountains beyond | sand |
| denali | Alaska | the massive snowy Denali massif above golden tundra and a moose | tundra |
| dry-tortugas | Florida | a red-brick hexagonal sea fort on a tiny key in turquoise water, a frigatebird above | water |
| gates-of-the-arctic | Alaska | jagged granite peaks above a wild river valley, caribou crossing under the midnight sun | gravel bar |
| gateway-arch | Missouri | the gleaming stainless steel arch rising above the Mississippi riverfront at sunset | river |
| glacier-bay | Alaska | a blue tidewater glacier calving into the bay, a humpback whale tail and a kayak | bay water |
| grand-canyon | Arizona | layered red and orange canyon walls under a dramatic sky, the Colorado River glinting far below, a condor soaring | canyon rim |
| grand-teton | Wyoming | jagged Teton peaks reflected in a calm river bend, an old wooden barn and a bison | meadow |
| great-basin | Nevada | an ancient twisted bristlecone pine on a rocky slope below snowy Wheeler Peak | rocky ground |
| great-sand-dunes | Colorado | towering sand dunes at the foot of snowy mountains with a shallow creek | creek sand |
| great-smoky-mountains | North Carolina and Tennessee | layers of blue misty ridges at sunrise, a black bear and an old log cabin | meadow |
| guadalupe-mountains | Texas | the sheer limestone face of El Capitan rising above the Chihuahuan desert | desert scrub |
| haleakala | Hawaii | a vast volcanic crater of red and black cinder cones above a sea of clouds, a silversword plant | cinder |
| hawaii-volcanoes | Hawaii | a glowing lava flow pouring into the ocean under a steam plume, ʻōhiʻa blossoms | black lava rock |
| hot-springs | Arkansas | a row of historic bathhouses beneath forested hills with steam rising from a spring | stone path |
| indiana-dunes | Indiana | grassy dunes above a wide Lake Michigan beach at sunset with a distant city skyline | sand and dune grass |
| isle-royale | Michigan | a rocky Lake Superior shoreline with spruce forest, a moose standing in the shallows, a lighthouse | lake water |
| joshua-tree | California | twisted Joshua trees among giant rounded boulder piles at golden hour | desert sand |
| katmai | Alaska | a brown bear catching a leaping salmon at a waterfall, volcanic peaks behind | river water |
| kenai-fjords | Alaska | a glacier pouring into a deep fjord, puffins and an orca fin | fjord water |
| kings-canyon | California | a deep granite canyon with the Kings River, giant sequoias on the slope | river rocks |
| kobuk-valley | Alaska | golden arctic sand dunes beside a river with migrating caribou | river sand |
| lake-clark | Alaska | a turquoise lake below steaming volcanic peaks, a floatplane on the water | lake water |
| lassen-volcanic | California | a snow-streaked volcanic peak above a lake, steaming fumaroles | lake shore |
| mammoth-cave | Kentucky | a huge cave passage lit by lantern light, a hiker silhouette, forest above the entrance | cave floor |
| mesa-verde | Colorado | stone cliff dwellings built into a sandstone alcove high on a canyon wall | canyon rock |
| mount-rainier | Washington | a massive glaciated volcano above a wildflower meadow of lupine and paintbrush | wildflowers |
| new-river-gorge | West Virginia | a steel arch bridge spanning a deep forested gorge with whitewater below | river |
| north-cascades | Washington | jagged glaciated peaks above a vivid turquoise reservoir lake | lake water |
| olympic | Washington | a mossy temperate rainforest with giant ferns beside a misty coastline of sea stacks | forest floor |
| petrified-forest | Arizona | rainbow-colored petrified logs on banded badlands of the Painted Desert | desert clay |
| pinnacles | California | jagged volcanic rock spires above chaparral, a California condor soaring | chaparral |
| redwood | California | towering coast redwoods with sunbeams through fog, ferns at their base | ferns |
| rocky-mountain | Colorado | a high alpine lake below rugged peaks, an elk bugling in the meadow | meadow grass |
| saguaro | Arizona | giant saguaro cacti silhouetted against a blazing desert sunset with mountains | desert floor |
| sequoia | California | an enormous giant sequoia trunk towering over the forest, a small hiker for scale | forest floor |
| shenandoah | Virginia | the winding Skyline Drive along blue ridges in autumn colors, a white-tailed deer | meadow |
| theodore-roosevelt | North Dakota | painted badlands along the Little Missouri River, wild horses and bison | prairie grass |
| virgin-islands | U.S. Virgin Islands | a white-sand crescent bay of turquoise water framed by green hills and palms, sugar mill ruins | beach sand |
| voyageurs | Minnesota | a canoe on a calm northwoods lake among rocky islands with pines, northern lights above | lake water |
| white-sands | New Mexico | brilliant white gypsum dunes rippling toward distant blue mountains, a yucca | white sand |
| wind-cave | South Dakota | rolling mixed-grass prairie with a bison herd above a cave entrance in pine hills | prairie grass |
| wrangell-st-elias | Alaska | colossal ice-capped peaks above a vast glacier and an old copper mine building | gravel moraine |
| yellowstone | Wyoming, Montana and Idaho | Old Faithful-style geyser erupting beside a steaming rainbow hot spring, a bison | geyser basin |
| yosemite | California | a granite valley with a sheer half-dome monolith and a tall waterfall, pines below | valley meadow |

## Support art prompts (already generated, in `support-1/`)

Each **badge** prompt was: "Round medallion badge illustration in vintage mid-century national park poster style, screen-print flat layered color shapes, subtle paper grain, palette of teal, burnt orange, cream, deep forest green and dusky pink. A perfect circle centered in the frame, its edge nearly touching the frame; everything outside the circle is plain flat cream. Inside the circle: {scene}. Absolutely no text, letters, words, numbers, logos or signatures." The scenes were:

- first: a trailhead sign post with a pennant
- ten: a campfire and tent under stars
- q: a summit cairn above clouds
- f: an eagle over a canyon
- all: a merged panorama (peaks, arches, sequoia, coast, glacier) under a sunburst
- m5: a red sandstone arch at sunset
- ak: a snowy Alaskan peak, tundra, fireweed, grizzly
- b48: a tropical volcanic island with a compass rose and a distant glacier peak

**Home header** (21:9): STYLE + "one continuous wide panorama… hills on the far left, granite domes and sequoias, red desert canyons and a sandstone arch, snowy peaks, a rocky Atlantic coastline on the far right. The left third is calm… so text can sit on it." **Map texture** (16:9): "Subtle seamless vintage paper texture… cream and pale sand… extremely faint topographic contour lines, very low contrast… no text." **Logo** (`gpt_image_2_6`, SVG): "Minimal flat vector logo mark… elongated six-sided shield in #1f4d3a, two-peak mountain silhouette in #f5f2ec, half rising sun in #f2b45c… no text… legible at 16px."
