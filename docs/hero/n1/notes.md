# Street 4: the N1, George Walker Bush Highway (M5 Track B)

From the Tetteh Quarshie Interchange west to Mallam Junction (about 14 km): Dzorwulu, Abelemkpe, Achimota, Akweteyman,
Kwashieman, Odorkor, Mallam. Specs in `src/hero/areas/n1.ts` (area `n1`, bounds [-7700,-4900,4600,1500]); one hand-built
model (`blender/landmarks/n1_green.py`).

Inventory: `inventory.json`, `inventory.md` here (`tools/hero/inventory.py n1 --road="George Walker Bush Highway"
--buffer=140`): 8,143 buildings in the corridor. Most are one or two storeys and stay procedural.

## What the corridor is like

- **Mostly low.** Shops, churches, markets, workshops and houses. Few buildings top five storeys, and most of those
  cluster at the east end (Dzorwulu, next to the interchange).
- **The tall footprints are often unreliable.** Several of Open Buildings' tallest are sites or bare frames in the 2024
  Street View. Some carry a tower crane's height (44 to 51 m in front of the curved glass office by the Petroleum
  Commission). Others are a stale car park (in front of the SEED tower). Frames are drawn as frames (`frame()` helper:
  slab edges, columns, open floors, a few shuttered bays), and the stale footprints are skipped.
- **Street View is uneven.** West of Kwashieman the westbound carriageway has only Mar/May 2016, too old to author from
  (much has been built since), but the eastbound carriageway has Aug and Sept 2024 all the way to Mallam: the west is
  authored from those.

## References (looked at only, nothing saved or traced)

Street View on the highway and the Accra-Tema Motorway end (Jul to Sept 2024), the panos given in each spec's comment.
Satellite for roof shapes only.

## Built

**Tetteh Quarshie to Dzorwulu:**
- The dark glass tower called the Stanford SEED Innovation Center in the data: about thirteen storeys of near-black
  glass, a checkerboard lower half, a lighter middle band and a white louvred crown. Its stale car park footprint is
  skipped.
- Tullow Ghana's offices: a white frame round dark glass, with a white wing.
- The curved Deloitte building beside Tullow: white bands and ribbon glazing.
- Nestle Ghana and the nine-storey brown-beige tower behind it, with its white core.
- The curved five-storey glass office by the Petroleum Commission, with the frame and crane going up beside it.
- Three bare frames: one of ten storeys across the highway, the apartment block behind its hoarding, and the frame
  next to the crane.

**Abelemkpe and Achimota:**
- 20 N1: seven storeys, white and grey piers between blue glass bays, and a rounded top storey.
- Sal Heights (hand-built, `n1_green.py`; the id is still `n1-green`, "the green faceted building" before Kobina named
  it and sent his screenshots, 11 Oct): rebuilt from them. The first model had it as a tapering wedge in front of a
  seven-storey block; it is two grids meeting. The white block follows the plots (28.5 degrees): five storeys under a
  roof terrace, cream to the south, pale yellow to the east, white tile to the north, the tiled stair tower at its
  south-west corner with five slot windows and a strip of blue glass up its north edge. Everything green follows the
  highway (7.5 degrees): a three-storey wing 11 m long and 3 m deep on the north face, its east end leaning out as a
  prow over a balcony; a five-storey part west of it under a roof rising to a ridge 20 m up; and from the ridge a
  plane of blue glass 10.5 m wide, in a chequered green frame, falling west over the entrance to a fascia one storey
  up on ochre columns. The cladding is dark green with light green panels in a chequer of two-panel blocks, windows
  of many sizes scattered over it. Also drawn: the highway wall (white under an ochre coping), the front wall, the
  black gate between ochre piers, the gatehouse. No lettering.
  - Storeys counted, not taken from the data: the tower's five slot windows are its half-landings, so five storeys
    (floor to floor taken as 3.7 m: block 19.2 m, tower 21.6 m, ridge 20.2 m; the data had 23 to 26.7 m).
  - OSM's three outlines: way/1424426388 is the stair tower, way/1424426390 the block's roof along the highway, and
    way/1424426389 lies over the yard to the south (a facade traced from a leaning satellite view); all three are
    replaced. The plan here is fitted to the first two and to the satellite's roof (looked at only).
  - One mesh and two instanced quads (the light panel 135 times, the glass 167 times): 851 triangles, 38 KB, three
    draws; the model before was 2,064 triangles, 119 KB, two draws.
  - Not known, drawn plainly: the ground floor behind the highway wall, the walls on the south and east of the plot,
    how deep the green wing is (3 to 5 m by different photos), the roof's stair-head room and shade (from the
    satellite). Railings (roof terrace, balconies, the front fence) are written but switched off (`RAILS`) until a
    landmark's small parts have a detail range.
  - Poses `n1-green-n`, `-ne`, `-front`, `-back`, `-nw`, `-s`, `-air`; shots `docs/screens/sal-heights/` (the model
    before in `docs/screens/sal-heights-before/`).
- The ten-storey frame with its six-storey wing at Abelemkpe.

**Akweteyman to Kwashieman:**
- Assemblies of God, Liberty Centre: a stone front with a tall arched window of blue glass, a tower with a white cross,
  and a white hall behind. Open Buildings' 28.8 m is the tower's top.
- Akro-Gate Towers (OSM's name for the eastern footprint): a pair of four-storey blocks over glass shopfronts under one
  red canopy. The western block is tan with vertical louvre fins; the eastern is beige with punched windows. The bank's
  sign is left out.
- The Kwashieman market block (beige render, galleries with railings on the upper floors, blue-framed windows, open
  shopfronts) and its green two-storey neighbour.
- The five-storey block north of the highway at Kwashieman: grey frame, stone-pattern tile, yellow window surrounds and
  strips. It was still under scaffolding in Aug 2024 and is built here as finished; its arched windows are square-headed.

**Kwashieman to Mallam** (eastbound panos, Aug/Sept 2024; two- and three-storey blocks under pitched roofs go through
the procedural kernel with the roof, colours and height seen, `pitched()`):
- Kwashieman: the blue glass office; Famous Hotel (teal, wide blue windows); across the highway the galleried block
  with a bare top storey, the green house under a gable and the unfinished beige block.
- Hotel De Kofcee and Kata Hostel (five storeys of galleries with brown parapets, a perforated brick stair shaft, an
  arcade).
- Sakaman: the charcoal block with a red band at every floor and its salmon neighbour; across the junction the red
  block with balconies and the pink and yellow blocks under hip roofs; the unfinished institutional block with the
  maroon roof.
- Odorkor: the three-storey block with a glass shopfront floor and a roofed bare top storey; Been-To Complex (pink and
  green); a bare frame and a beige galleried block across from it.
- Awoshie: the brick-clad block with balconies and a corner tower; Victory Bible Church International (sandstone hall
  under a band of dark slate panels, its taller block and grey bay; the sign and cross left out).
- Mallam: the cream L block with orange pilasters and stone stair towers; the office at the bus stop; south of the
  junction the salmon galleried block and the cream-yellow block under a green roof.

Searchable in Fly-to ("Building"): the named ones above.

## Left for later

- Behind the frontage and not seen from the highway: the large block at Mallam (w985792525), Peace Chapel
  (ob@-3952.6,-784.6), the 25 m footprint south of Kwashieman (ob@-3387.5,-595.7) and the 16 to 19 m ones near it
  (Open Buildings; the side road shows three-storey blocks there).
- The frames: when they are finished, they get their skins.
- Sal Heights: Kobina's look at the rebuilt model; its railings; landmark glass stays dark at night (every landmark's
  panes share one room seed in the loader).

Shots: `docs/screens/n1-v1/` (east), `docs/screens/n1-v2/` (west). Sheets: `docs/screens/hero-n1-sheet.jpg` (Dzorwulu to Kwashieman), `docs/screens/hero-n1-west-sheet.jpg` (Kwashieman to Mallam).
