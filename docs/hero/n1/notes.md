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
- **Street View is uneven.** Aug and Sept 2024 east of Kwashieman. West of it, along the highway towards Mallam, often
  only May 2016, which is too old to author from (much has been built since). There, only what the 2024 side-road panos
  show is authored.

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
- The green faceted building (hand-built, `n1_green.py`): a wedge of offices clad in a mosaic of two greens, with its
  faces leaning back as they rise, in front of a seven-storey block (lime-yellow east face, white north face).
  Street View from the north and north-east, Aug 2024.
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

Searchable in Fly-to ("Building"): the named ones above.

## Left for later

- West of Kwashieman to Mallam, wait for newer imagery or a site visit: Victory Bible Church (w615840843), the large
  block at Mallam (w985792525), Peace Chapel (ob@-3952.6,-784.6), and the 16 to 19 m footprints at Odorkor and Mallam.
- The frames: when they are finished, they get their skins.
- The colours of the green faceted building need one more look with you.

Shots: `docs/screens/n1-v1/`. Sheet: `docs/screens/hero-n1-sheet.jpg`.
